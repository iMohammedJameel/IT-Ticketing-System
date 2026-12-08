/*! Jameel IT — Help Desk & Ticketing Platform
 * © 2026 Mohammed Jameel · https://imohammedjameel.github.io/ · MIT License
 * Attribution notice — keep intact when copying/modifying (see LICENSE + NOTICE)
 * Signature: JMLIT-4FC9A6FEFD */
// E2E test: SIDEBAR — the component under special review.
// Covers: role-aware items (admin/agent/user), active-route highlighting,
// the open-ticket badge, the ≤768px drawer (hamburger + overlay + close
// behaviors), RTL/LTR mirroring of the drawer edge, brand/tagline/art
// rendering and the short-viewport art collapse (≤760px height).
// Auth comes from pre-built storage states (see auth.setup.js).
import { test, expect } from "@playwright/test";
import { ADMIN, STATE, VIEWPORTS, arrive, sidebarX } from "./helpers";

// The overlay is a CSS-Module (hashed) div with aria-hidden — the only
// FIXED-position aria-hidden div while the drawer is open on mobile.
async function overlayVisible(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('div[aria-hidden="true"]')].some(
      (el) =>
        getComputedStyle(el).position === "fixed" &&
        getComputedStyle(el).display !== "none"
    )
  );
}

test.describe("Sidebar — desktop (1280px, EN)", () => {
  test.use({ viewport: VIEWPORTS.laptop, storageState: STATE.admin });

  test.beforeEach(async ({ page }) => {
    await arrive(page, ADMIN.landing);
  });

  test("persistent panel docked to the inline-start edge", async ({ page }) => {
    const sidebar = page.locator("aside.app-sidebar");
    await expect(sidebar).toBeVisible();
    const box = await sidebar.boundingBox();
    expect(box.x).toBeCloseTo(0, 0); // flush left in LTR
    expect(Math.round(box.width)).toBe(238); // reference width
    expect(box.height).toBeGreaterThanOrEqual(800);
  });

  test("admin sees exactly the 7 reference nav items", async ({ page }) => {
    const nav = page.locator("aside.app-sidebar nav");
    await expect(nav.locator("a")).toHaveCount(7);
    for (const label of [
      "Dashboard",
      "Tickets",
      "My Queue",
      "New Ticket",
      "Knowledge Base",
      "Reports",
      "Settings",
    ]) {
      await expect(nav.locator("a", { hasText: label }).first()).toBeVisible();
    }
  });

  test("open-ticket badge renders a count for staff (soft — DB-dependent)", async ({ page }) => {
    // The badge only exists when open+inProgress > 0 (seeded demo data ships
    // open tickets; a pristine DB legitimately shows none — see Sidebar.jsx).
    const badges = await page.evaluate(() => {
      const spans = document.querySelectorAll("aside.app-sidebar nav span");
      return [...spans]
        .filter((s) => /^\d+$/.test(s.textContent.trim()))
        .map((s) => Number(s.textContent.trim()));
    });
    expect(badges.length).toBeLessThanOrEqual(1); // only the badge renders digits
    if (badges.length === 1) expect(badges[0]).toBeGreaterThan(0);
  });

  test("active route highlights the matching nav item (aria-current)", async ({ page }) => {
    await page.goto("/ticketslist");
    await expect(page.locator('a[href="/ticketslist"][aria-current="page"]')).toBeVisible();

    await page.goto("/kb");
    await expect(page.locator('a[href="/kb"][aria-current="page"]')).toBeVisible();
    // previous item lost the highlight
    await expect(page.locator('a[href="/ticketslist"][aria-current="page"]')).toHaveCount(0);
  });

  test("brand block + bottom art + tagline render", async ({ page }) => {
    const sidebar = page.locator("aside.app-sidebar");
    await expect(sidebar.getByText("Jameel", { exact: true })).toBeVisible();
    await expect(sidebar.getByText("IT TICKETING SYSTEM")).toBeVisible();
    // three-line tagline (reference copy)
    await expect(sidebar.getByText("Support Today")).toBeVisible();
    await expect(sidebar.getByText("Builds a Better")).toBeVisible();
    await expect(sidebar.getByText("Tomorrow")).toBeVisible();
    // decorative art is aria-hidden (extracted reference asset)
    await expect(sidebar.locator('img[aria-hidden="true"]')).toBeVisible();
  });
});

test.describe("Sidebar — role awareness (employee)", () => {
  test.use({ viewport: VIEWPORTS.laptop, storageState: STATE.user });

  test("employee: 5 items, no admin/agent links", async ({ page }) => {
    await arrive(page, "/home");
    const nav = page.locator("aside.app-sidebar nav");
    await expect(nav.locator("a")).toHaveCount(5);
    for (const label of ["Tickets", "My Tickets", "New Ticket", "Knowledge Base", "Settings"]) {
      await expect(nav.locator("a", { hasText: label }).first()).toBeVisible();
    }
    await expect(page.locator('a[href="/dashboard"]')).toHaveCount(0);
    await expect(page.locator('a[href="/reports"]')).toHaveCount(0);
    await expect(page.locator('a[href="/queue"]')).toHaveCount(0);
  });
});

test.describe("Sidebar — role awareness (agent)", () => {
  test.use({ viewport: VIEWPORTS.laptop, storageState: STATE.agent });

  test("agent: queue present, admin analytics absent", async ({ page }) => {
    await arrive(page, "/queue");
    const nav = page.locator("aside.app-sidebar nav");
    await expect(nav.locator("a")).toHaveCount(5);
    await expect(nav.locator("a", { hasText: "My Queue" }).first()).toBeVisible();
    await expect(page.locator('a[href="/dashboard"]')).toHaveCount(0);
    await expect(page.locator('a[href="/reports"]')).toHaveCount(0);
  });
});

test.describe("Sidebar — mobile drawer (375px, EN)", () => {
  test.use({ viewport: VIEWPORTS.mobile, storageState: STATE.admin });

  test.beforeEach(async ({ page }) => {
    await arrive(page, ADMIN.landing);
  });

  test("drawer is off-canvas until the hamburger opens it", async ({ page }) => {
    const sidebar = page.locator("aside.app-sidebar");
    await expect(sidebar).toBeVisible(); // rendered, translated off-screen

    // CLOSED → fully off the left edge (translateX(-100%) of 238px)
    expect(await sidebarX(page)).toBeLessThanOrEqual(-237);
    expect(await overlayVisible(page)).toBe(false);

    // Hamburger (aria-label t(nav.openMenu)) opens the drawer + overlay
    await page.getByRole("button", { name: "Open sidebar menu" }).click();
    await expect.poll(() => sidebarX(page)).toBeCloseTo(0, 1);
    expect(await overlayVisible(page)).toBe(true);

    // Tapping the dimmed area (right of the 238px drawer) closes it
    await page.mouse.click(300, 350);
    await expect.poll(() => sidebarX(page)).toBeLessThanOrEqual(-237);
    expect(await overlayVisible(page)).toBe(false);
  });

  test("choosing a link closes the drawer and navigates", async ({ page }) => {
    await page.getByRole("button", { name: "Open sidebar menu" }).click();
    await expect.poll(() => sidebarX(page)).toBeCloseTo(0, 1);

    await page.locator('aside.app-sidebar a[href="/ticketslist"]').click();
    await page.waitForURL("**/ticketslist");
    await expect.poll(() => sidebarX(page)).toBeLessThanOrEqual(-237);
  });

  test("page content is reachable without ever opening the drawer", async ({ page }) => {
    // The drawer must not trap the layout: main content + navbar work closed
    await expect(page.locator("#main-content")).toBeVisible();
    await expect(page.locator("nav.app-navbar")).toBeVisible();
  });
});

test.describe("Sidebar — RTL desktop (Arabic)", () => {
  test.use({ viewport: VIEWPORTS.laptop, storageState: STATE.adminArabic });

  test("panel docks to the RIGHT edge with Arabic labels", async ({ page }) => {
    await arrive(page, ADMIN.landing);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    const sidebar = page.locator("aside.app-sidebar");
    const box = await sidebar.boundingBox();
    expect(Math.round(box.x)).toBe(1280 - 238); // flush right (mirrored)

    const nav = sidebar.locator("nav");
    for (const label of ["لوحة التحكم", "التذاكر", "طابوري", "قاعدة المعرفة", "الإعدادات"]) {
      await expect(nav.locator("a", { hasText: label }).first()).toBeVisible();
    }
  });
});

test.describe("Sidebar — RTL mobile drawer (Arabic)", () => {
  test.use({ viewport: VIEWPORTS.mobile, storageState: STATE.adminArabic });

  test("drawer slides from the RIGHT", async ({ page }) => {
    await arrive(page, ADMIN.landing);

    // CLOSED → off the RIGHT edge (translateX(100%))
    await expect.poll(() => sidebarX(page)).toBeGreaterThanOrEqual(374);

    // Hamburger (AR aria-label) opens it from the right
    await page.getByRole("button", { name: "فتح القائمة الجانبية" }).click();
    await expect.poll(() => sidebarX(page)).toBeCloseTo(375 - 238, 1);
    expect(await overlayVisible(page)).toBe(true);

    // Tapping the dimmed area (left of the drawer) closes it
    await page.mouse.click(60, 350);
    await expect.poll(() => sidebarX(page)).toBeGreaterThanOrEqual(374);
    expect(await overlayVisible(page)).toBe(false);
  });
});

test.describe("Sidebar — short viewport (≤760px height)", () => {
  test.use({ storageState: STATE.admin });

  test("decoration folds away, navigation survives", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 700 });
    await arrive(page, ADMIN.landing);

    // The art/tagline/gold bar collapse; the nav itself stays usable
    const artDisplay = await page.evaluate(() => {
      const el = document.querySelector('aside.app-sidebar img[aria-hidden="true"]');
      return el ? getComputedStyle(el).display : "missing";
    });
    expect(["none", "missing"]).toContain(artDisplay);
    await expect(page.locator("aside.app-sidebar nav a").first()).toBeVisible();
  });
});
