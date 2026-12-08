/*! Jameel IT — Help Desk & Ticketing Platform
 * © 2026 Mohammed Jameel · https://imohammedjameel.github.io/ · MIT License
 * Attribution notice — keep intact when copying/modifying (see LICENSE + NOTICE)
 * Signature: JMLIT-4FC9A6FEFD */
// E2E test: BILINGUAL / RTL ⇄ LTR — language default, persistence and
// switching across the app (login page → navbar), direction mirroring,
// and localized table headers.
// NOTE: navigations use waitUntil "domcontentloaded" — the login page pulls
// Google Fonts + a large webp; a slow external fetch once stalled the
// window "load" event for 30s and failed the goto. The visibility
// assertions below are the real readiness gate.
import { test, expect } from "@playwright/test";
import { ADMIN, STATE, arrive } from "./helpers";

test.describe("Language — default + persistence", () => {
  test("a fresh visit starts in Arabic RTL (the app default)", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    // RTL Bootstrap build is the active stylesheet
    await expect(page.locator('link[href*="bootstrap.rtl.min.css"]')).toHaveCount(1);
  });

  test("language choice survives a reload", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.locator('button:has-text("EN")').first().waitFor({ state: "visible", timeout: 10_000 });
    await page.locator('button:has-text("EN")').first().click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");

    // Persisted (localStorage app_language) — a reload keeps LTR
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect(await page.evaluate(() => localStorage.getItem("app_language"))).toBe("en");
  });

  test("language carries through login into the app", async ({ page }) => {
    // UI login (subject of this test: the language choice survives the
    // login POST → dashboard transition)
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.locator('button:has-text("EN")').first().waitFor({ state: "visible", timeout: 10_000 });
    await page.locator('button:has-text("EN")').first().click();
    await page.fill('input[type="email"]', ADMIN.email);
    await page.fill('input[type="password"]', ADMIN.password);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard", { timeout: 15_000 });

    // Still English inside the app
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.getByText("Total Tickets")).toBeVisible({ timeout: 10_000 });
  });
});

test.describe("Language — navbar switch inside the app", () => {
  test.use({ storageState: STATE.admin });

  test.beforeEach(async ({ page }) => {
    await arrive(page, ADMIN.landing); // boots EN/LTR from the state file
  });

  test("navbar button flips the whole app to Arabic RTL in place", async ({ page }) => {
    // EN mode → the navbar button SHOWS "العربية" (t(common.language));
    // match by text — its aria-label is the longer "Switch to Arabic".
    const langBtn = page.locator("nav.app-navbar button").filter({ hasText: "العربية" });
    await expect(langBtn).toBeVisible();
    await langBtn.click();

    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator('link[href*="bootstrap.rtl.min.css"]')).toHaveCount(1);

    // Sidebar flipped to Arabic labels
    const sidebar = page.locator("aside.app-sidebar");
    await expect(sidebar.getByText("لوحة التحكم")).toBeVisible();
    await expect(sidebar.getByText("الإعدادات")).toBeVisible();

    // Same route — switching never moves the user
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("switches back to English LTR from Arabic", async ({ page }) => {
    await page.locator("nav.app-navbar button").filter({ hasText: "العربية" }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    // AR mode → the navbar button SHOWS "English" (t(common.language))
    await page.locator("nav.app-navbar button").filter({ hasText: "English" }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator('link[href*="bootstrap.min.css"]')).toHaveCount(1);
    await expect(page.locator("aside.app-sidebar").getByText("Dashboard")).toBeVisible();
  });

  test("language switch keeps the current page", async ({ page }) => {
    await page.goto("/settings");
    await page.locator("#main-content").waitFor({ state: "visible" });
    await page.locator("nav.app-navbar button").filter({ hasText: "العربية" }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page).toHaveURL(/\/settings$/); // did not navigate away
  });
});

test.describe("RTL — localized content inside pages", () => {
  test.use({ storageState: STATE.adminArabic });

  test("tickets table renders Arabic headers + RTL direction", async ({ page }) => {
    await arrive(page, ADMIN.landing);
    await page.goto("/ticketslist");
    await page.locator("table").waitFor({ state: "visible", timeout: 15_000 });

    await expect(page.locator("th", { hasText: "رقم التذكرة" })).toBeVisible();
    await expect(page.locator("th", { hasText: "أنشأها" })).toBeVisible();
    await expect(page.locator("th", { hasText: "الحالة" })).toBeVisible();

    // The table itself sits inside the RTL flow (its FIRST column starts
    // at the right edge)
    const first = await page.evaluate(() => {
      const th = document.querySelector("table thead th");
      return th.getBoundingClientRect().x;
    });
    expect(first).toBeGreaterThan(600); // right half of a 1280 viewport
  });

  test("dashboard renders its Arabic heading + stat labels", async ({ page }) => {
    await arrive(page, ADMIN.landing);
    // Scope to the page <h1> — the same string also appears in the sidebar
    await expect(page.locator("h1", { hasText: "لوحة التحكم" })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText("إجمالي التذاكر")).toBeVisible({ timeout: 10_000 });
  });
});
