/*! Jameel IT — Help Desk & Ticketing Platform
 * © 2026 Mohammed Jameel · https://imohammedjameel.github.io/ · MIT License
 * Attribution notice — keep intact when copying/modifying (see LICENSE + NOTICE)
 * Signature: JMLIT-4FC9A6FEFD */
// E2E test: RESPONSIVE DESIGN — every page at every breakpoint.
// Mirrors the manual visual review: phone (375), tablet (768 — the
// inclusive drawer breakpoint), laptop (1280) and desktop (1440).
// The invariant under test: NO horizontal scrolling on any page at any
// width, the main content + navbar always render, and the chrome
// (sidebar drawer / search trigger / user chip) collapses correctly.
// Auth comes from pre-built storage states (see auth.setup.js).
import { test, expect } from "@playwright/test";
import {
  ADMIN,
  STATE,
  USER,
  VIEWPORTS,
  arrive,
  expectNoHorizontalOverflow,
} from "./helpers";

const ADMIN_ROUTES = [
  "/dashboard",
  "/ticketslist",
  "/tickets",
  "/kb",
  "/settings",
  "/users",
  "/reports",
  "/notifications",
  "/queue",
];

const USER_ROUTES = ["/home", "/tickets", "/ticketslist", "/kb", "/settings", "/notifications"];

// The context is already authenticated (storage state) — just sweep.
async function sweepRoutes(page, routes, viewport, label) {
  await page.setViewportSize(viewport);
  for (const route of routes) {
    await page.goto(route);
    await page.locator("#main-content").waitFor({ state: "visible", timeout: 15_000 });
    await expectNoHorizontalOverflow(page, `${label} ${route}`);
    await expect(page.locator("nav.app-navbar")).toBeVisible();
  }
}

test.describe("Responsive — admin pages (EN/LTR)", () => {
  test.use({ storageState: STATE.admin });

  test.beforeEach(async ({ page }) => {
    await arrive(page, ADMIN.landing);
  });

  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    test(`all admin pages stay overflow-free at ${name} (${viewport.width}×${viewport.height})`, async ({ page }) => {
      await sweepRoutes(page, ADMIN_ROUTES, viewport, name);
    });
  }

  test("ticket detail page is responsive at every breakpoint", async ({ page }) => {
    // Grab a real ticket URL once from the seeded list
    await page.goto("/ticketslist");
    const firstRow = page.locator('table tbody tr[tabindex="0"]').first();
    await firstRow.waitFor({ state: "visible", timeout: 15_000 });
    await firstRow.click();
    await page.waitForURL("**/tickets/*", { timeout: 10_000 });
    const ticketUrl = page.url();

    for (const viewport of Object.values(VIEWPORTS)) {
      await page.setViewportSize(viewport);
      await page.goto(ticketUrl);
      await expect(page.locator(".stepper")).toBeVisible({ timeout: 15_000 });
      await expectNoHorizontalOverflow(page, `ticket detail ${viewport.width}w`);
    }
  });
});

test.describe("Responsive — employee pages (EN/LTR)", () => {
  test.use({ storageState: STATE.user });

  test("employee pages stay overflow-free on phone + desktop", async ({ page }) => {
    await arrive(page, USER.landing);
    await sweepRoutes(page, USER_ROUTES, VIEWPORTS.mobile, "mobile");
    await sweepRoutes(page, USER_ROUTES, VIEWPORTS.desktop, "desktop");
  });
});

test.describe("Responsive — admin pages in ARABIC (RTL)", () => {
  test.use({ storageState: STATE.adminArabic });

  test("RTL pages stay overflow-free on phone + desktop", async ({ page }) => {
    await arrive(page, ADMIN.landing);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    for (const viewport of [VIEWPORTS.mobile, VIEWPORTS.desktop]) {
      await page.setViewportSize(viewport);
      for (const route of ADMIN_ROUTES) {
        await page.goto(route);
        await page.locator("#main-content").waitFor({ state: "visible", timeout: 15_000 });
        await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
        await expectNoHorizontalOverflow(page, `RTL ${viewport.width}w ${route}`);
      }
    }
  });
});

test.describe("Responsive — app chrome collapse rules", () => {
  test.use({ storageState: STATE.admin });

  test("navbar: hamburger + search trigger + user chip per breakpoint", async ({ page }) => {
    await arrive(page, ADMIN.landing);
    const hamburger = page.getByRole("button", { name: "Open sidebar menu" });
    const searchTrigger = page.getByRole("button", {
      name: "Search tickets, articles, or anything",
    });

    // ≤480px phone: hamburger shown, ⌘K trigger hidden, user chip compact
    await page.setViewportSize(VIEWPORTS.mobile);
    await expect(hamburger).toBeVisible();
    await expect(searchTrigger).toBeHidden();
    const metaMobile = await page.evaluate(() => {
      const el = document.querySelector("nav.app-navbar span[class*='userMeta']");
      return el ? getComputedStyle(el).display : "missing";
    });
    expect(["none", "missing"]).toContain(metaMobile);

    // Desktop: hamburger hidden, ⌘K trigger shown, name+role chip shown
    await page.setViewportSize(VIEWPORTS.laptop);
    await expect(hamburger).toBeHidden();
    await expect(searchTrigger).toBeVisible();
    const userMeta = page.locator("nav.app-navbar span[class*='userMeta']");
    await expect(userMeta).toBeVisible();
  });

  test("background artwork is desktop-only (hidden on phones)", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.mobile);
    await page.goto("/dashboard");
    await page.locator("#main-content").waitFor({ state: "visible" });
    const mobileDisplay = await page.evaluate(() => {
      const el = document.querySelector(".app-bg-art");
      return el ? getComputedStyle(el).display : "missing";
    });
    expect(["none", "missing"]).toContain(mobileDisplay);

    await page.setViewportSize(VIEWPORTS.laptop);
    await page.goto("/dashboard");
    await page.locator("#main-content").waitFor({ state: "visible" });
    const desktopDisplay = await page.evaluate(() => {
      const el = document.querySelector(".app-bg-art");
      return el ? getComputedStyle(el).display : "missing";
    });
    expect(desktopDisplay).not.toBe("none");
  });

  test("sidebar: drawer at exactly 768, persistent at 1024", async ({ page }) => {
    // The media query is max-width:768 INCLUSIVE — 768 itself is a drawer
    await page.setViewportSize(VIEWPORTS.tablet); // 768×1024
    await page.goto("/dashboard");
    await page.locator("aside.app-sidebar").waitFor({ state: "visible", timeout: 15_000 });
    const drawerX = await page.evaluate(() => {
      const el = document.querySelector("aside.app-sidebar");
      return el ? getComputedStyle(el).position + "|" + el.getBoundingClientRect().x : "missing";
    });
    expect(drawerX).toContain("fixed");
    expect(parseFloat(drawerX.split("|")[1])).toBeLessThanOrEqual(-237);

    // 1024+ → back to the persistent inline panel
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto("/dashboard");
    await page.locator("aside.app-sidebar").waitFor({ state: "visible", timeout: 15_000 });
    const panel = await page.evaluate(() => {
      const el = document.querySelector("aside.app-sidebar");
      return el ? getComputedStyle(el).position + "|" + el.getBoundingClientRect().x : "missing";
    });
    expect(panel).toContain("relative");
    expect(parseFloat(panel.split("|")[1])).toBeCloseTo(0, 0);
  });
});
