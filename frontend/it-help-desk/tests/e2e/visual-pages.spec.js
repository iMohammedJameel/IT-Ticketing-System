/*! Jameel IT — Help Desk & Ticketing Platform
 * © 2026 Mohammed Jameel · https://imohammedjameel.github.io/ · MIT License
 * Attribution notice — keep intact when copying/modifying (see LICENSE + NOTICE)
 * Signature: JMLIT-4FC9A6FEFD */
// E2E test: PAGE INVENTORY — every route, every role, renders its key
// content (no blank pages / crashed chunks), the dark mode persists, the
// layout landmarks exist, and no uncaught exceptions fire while touring.
// Auth comes from pre-built storage states (see auth.setup.js).
import { test, expect } from "@playwright/test";
import { ADMIN, AGENT, STATE, USER, arrive } from "./helpers";

// Route → the one piece of content that proves the right chunk loaded.
const ADMIN_PAGES = [
  ["/dashboard", ["Dashboard", "Total Tickets", "Recent Tickets"]],
  ["/ticketslist", ["Tickets List", "Ticket #", "Created By", "SLA"]],
  ["/tickets", ["Create New Ticket"]],
  ["/kb", ["Knowledge Base", "Browse articles and FAQ"]],
  ["/settings", ["Personal Details", "Job Details"]],
  ["/users", ["Add User"]],
  ["/reports", ["Reports", "Analytics and performance reports"]],
  ["/notifications", ["Notifications"]],
  ["/queue", ["My Queue"]],
];

const USER_PAGES = [
  ["/home", ["Hi Ahmed"]],
  ["/tickets", ["Create New Ticket"]],
  ["/ticketslist", ["Tickets List", "Ticket #"]],
  ["/kb", ["Knowledge Base"]],
  ["/settings", ["Personal Details"]],
  ["/notifications", ["Notifications"]],
];

async function visitPages(page, pages) {
  const errors = [];
  page.on("pageerror", (err) => errors.push(String(err)));

  for (const [route, texts] of pages) {
    await page.goto(route);
    await page.locator("#main-content").waitFor({ state: "visible", timeout: 15_000 });
    for (const text of texts) {
      // page content only — the sidebar/navbar chrome is excluded.
      // .first(): some strings legitimately occur in more than one node
      // (e.g. “Reports” inside the page subtitle) — strict mode would
      // otherwise fail on the SECOND match.
      await expect(
        page.locator("#main-content").getByText(text, { exact: false }).first(),
        `${route} should render “${text}”`
      ).toBeVisible({ timeout: 10_000 });
    }
  }
  return errors;
}

test.describe("Page inventory — admin", () => {
  test.use({ storageState: STATE.admin });

  test("every admin page renders its key content with zero page errors", async ({ page }) => {
    await arrive(page, ADMIN.landing);
    const errors = await visitPages(page, ADMIN_PAGES);
    expect(errors, "uncaught page errors while touring admin pages").toEqual([]);
  });
});

test.describe("Page inventory — employee", () => {
  test.use({ storageState: STATE.user });

  test("every employee page renders its key content", async ({ page }) => {
    await arrive(page, USER.landing);
    const errors = await visitPages(page, USER_PAGES);
    expect(errors, "uncaught page errors while touring employee pages").toEqual([]);
  });
});

test.describe("Page inventory — agent", () => {
  test.use({ storageState: STATE.agent });

  test("agent queue renders (role-aware landing /queue)", async ({ page }) => {
    await arrive(page, AGENT.landing);
    await expect(page.getByText("My Queue")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("#main-content")).toBeVisible();
  });
});

test.describe("Page inventory — public (unauthenticated, AR default)", () => {
  // Fresh contexts boot in the app default: ARABIC/RTL.
  test("register page renders", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByText("أنشئ حسابك")).toBeVisible({ timeout: 10_000 });
  });

  test("forgot-password page renders", async ({ page }) => {
    await page.goto("/forgot-password");
    await expect(page.locator("h2", { hasText: "إعادة تعيين كلمة المرور" })).toBeVisible({ timeout: 10_000 });
  });

  test("root redirects to /login", async ({ page }) => {
    await page.goto("/");
    await page.waitForURL("**/login", { timeout: 10_000 });
    await expect(page.getByText("أهلًا بعودتك")).toBeVisible();
  });
});

test.describe("Dark mode — persists and renders everywhere", () => {
  test.use({ storageState: STATE.admin });

  test.beforeEach(async ({ page }) => {
    await arrive(page, ADMIN.landing);
  });

  test("toggle swaps the theme attribute + body surface and persists", async ({ page }) => {
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    const lightBody = await page.evaluate(() =>
      getComputedStyle(document.body).backgroundColor
    );

    // Toggle on (aria-label flips per state — target by the moon/sun labels)
    await page.click('button[aria-label*="dark mode"]');
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const darkBody = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBody).not.toBe(lightBody); // the surface actually changed

    // Theme persists across navigation (localStorage "theme")
    await page.goto("/ticketslist");
    await page.locator("#main-content").waitFor({ state: "visible" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");

    // Pages still render their content in dark mode (no blank/dark void)
    await expect(page.locator("th", { hasText: "Ticket #" })).toBeVisible({ timeout: 10_000 });

    // Toggle back to light
    await page.click('button[aria-label*="light mode"]');
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });
});

test.describe("Layout landmarks + keyboard a11y", () => {
  test.use({ storageState: STATE.admin });

  test.beforeEach(async ({ page }) => {
    await arrive(page, ADMIN.landing);
  });

  test("shell exposes navbar / main / footer on every page", async ({ page }) => {
    for (const route of ["/dashboard", "/ticketslist", "/kb", "/settings"]) {
      await page.goto(route);
      await page.locator("#main-content").waitFor({ state: "visible", timeout: 15_000 });
      await expect(page.locator("nav.app-navbar")).toBeVisible();
      await expect(page.locator("#main-content")).toBeVisible();
      await expect(page.locator("footer.app-footer")).toBeVisible();
    }
  });

  test("skip-to-content is the first keyboard stop and jumps to main", async ({ page }) => {
    await page.goto("/dashboard");
    await page.locator("#main-content").waitFor({ state: "visible" });

    // First Tab lands on the skip link (visually hidden until focused)
    await page.keyboard.press("Tab");
    const skipped = await page.evaluate(() => document.activeElement?.className || "");
    expect(skipped).toContain("skip-link");

    // Following the link moves focus into the main region
    // (main carries tabIndex={-1} exactly for this skip-link target)
    await page.keyboard.press("Enter");
    const focusedMain = await page.evaluate(() => document.activeElement?.id || "");
    expect(focusedMain).toBe("main-content");
  });

  test("sidebar is an aria-labelled complementary landmark", async ({ page }) => {
    const sidebar = page.locator("aside.app-sidebar");
    await expect(sidebar).toHaveAttribute("aria-label", "Main navigation");
    await expect(sidebar.locator("nav a").first()).toBeVisible();
  });
});
