/*! Jameel IT — Help Desk & Ticketing Platform
 * © 2026 Mohammed Jameel · https://imohammedjameel.github.io/ · MIT License
 * Attribution notice — keep intact when copying/modifying (see LICENSE + NOTICE)
 * Signature: JMLIT-4FC9A6FEFD */
// E2E test: LOGIN PAGE — deep coverage of the login experience in both
// languages (the app default is ARABIC/RTL), form validation, password
// visibility, remember-me, outbound links, and mobile layout.
import { test, expect } from "@playwright/test";
import { ADMIN, VIEWPORTS, expectNoHorizontalOverflow } from "./helpers";

test.describe("Login page — bilingual + RTL/LTR", () => {
  test("defaults to Arabic RTL on a fresh visit", async ({ page }) => {
    await page.goto("/login");

    // Language + direction land on <html>
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    // Panel text + placeholders are Arabic
    await expect(page.getByText("أهلًا بعودتك")).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('input[type="email"]')).toHaveAttribute(
      "placeholder",
      "اسم المستخدم أو البريد الإلكتروني"
    );
    await expect(page.locator('input[type="password"]')).toHaveAttribute(
      "placeholder",
      "كلمة المرور"
    );
    await expect(page.getByText("بياناتك في أمان معنا")).toBeVisible();
  });

  test("EN toggle switches the page to English LTR", async ({ page }) => {
    await page.goto("/login");
    const en = page.locator('button:has-text("EN")').first();
    await en.waitFor({ state: "visible", timeout: 10_000 });
    await en.click();

    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByText("Welcome Back")).toBeVisible();
    await expect(page.locator('input[type="email"]')).toHaveAttribute(
      "placeholder",
      "Username or Email"
    );
    await expect(page.getByRole("button", { name: "Sign In" })).toBeVisible();
  });

  test("toggles back from EN to Arabic RTL", async ({ page }) => {
    await page.goto("/login");
    const en = page.locator('button:has-text("EN")').first();
    await en.waitFor({ state: "visible", timeout: 10_000 });
    await en.click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");

    await page.locator('button:has-text("عربي")').first().click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByText("أهلًا بعودتك")).toBeVisible();
  });

  test("RTL bootstrap build is swapped for the LTR one", async ({ page }) => {
    // The i18n provider swaps the actual Bootstrap stylesheet per direction.
    await page.goto("/login");
    await expect(page.locator('link[href*="bootstrap.rtl.min.css"]')).toHaveCount(1);

    const en = page.locator('button:has-text("EN")').first();
    await en.waitFor({ state: "visible", timeout: 10_000 });
    await en.click();
    await expect(page.locator('link[href*="bootstrap.rtl.min.css"]')).toHaveCount(0);
    await expect(page.locator('link[href*="bootstrap.min.css"]')).toHaveCount(1);
  });
});

test.describe("Login page — validation (Arabic UX)", () => {
  test("empty submit shows the Arabic 'email required' error", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();
    await expect(page.locator('[role="alert"]')).toHaveText("البريد الإلكتروني مطلوب");
  });

  test("malformed email shows the Arabic validation error", async ({ page }) => {
    await page.goto("/login");
    await page.fill('input[type="email"]', "not-an-email");
    await page.fill('input[type="password"]', "whatever123");
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();
    await expect(page.locator('[role="alert"]')).toHaveText("يرجى إدخال بريد إلكتروني صحيح");
  });

  test("missing password shows the Arabic validation error", async ({ page }) => {
    await page.goto("/login");
    await page.fill('input[type="email"]', ADMIN.email);
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();
    await expect(page.locator('[role="alert"]')).toHaveText("كلمة المرور مطلوبة");
  });

  test("wrong credentials surface a localized server error", async ({ page }) => {
    await page.goto("/login");
    await page.fill('input[type="email"]', ADMIN.email);
    await page.fill('input[type="password"]', "definitely-wrong");
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();
    await expect(page.locator('[role="alert"]')).toContainText(
      "البريد الإلكتروني أو كلمة المرور غير صحيحة",
      { timeout: 10_000 }
    );
    // Still on the login page — no redirect
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe("Login page — form controls", () => {
  test("password eye toggles visibility (AR labels)", async ({ page }) => {
    await page.goto("/login");
    const pw = page.locator('input[type="password"]');
    await pw.fill("Secret123");

    // Hidden by default → aria-label "إظهار كلمة المرور"
    const eye = page.getByRole("button", { name: "إظهار كلمة المرور" });
    await eye.click();
    await expect(page.locator('input[type="text"]')).toBeVisible(); // revealed
    await expect(page.locator('input[type="password"]')).toHaveCount(0);

    // Hide again → aria-label "إخفاء كلمة المرور"
    await page.getByRole("button", { name: "إخفاء كلمة المرور" }).click();
    await expect(page.locator('input[type="password"]')).toBeVisible();
    await expect(page.locator('input[type="text"]')).toHaveCount(0);
  });

  test("remember-me is checked by default and toggleable", async ({ page }) => {
    await page.goto("/login");
    const remember = page.locator('input[type="checkbox"]');
    await expect(remember).toBeChecked(); // reference design ships it filled
    await remember.click();
    await expect(remember).not.toBeChecked();
    await remember.click();
    await expect(remember).toBeChecked();
  });

  test("forgot-password link navigates to the reset page", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("link", { name: "نسيت كلمة المرور؟" }).click();
    await page.waitForURL("**/forgot-password", { timeout: 10_000 });
    // The Arabic reset page renders its heading (scope to <h2> — the same
    // string is also the submit button's label)
    await expect(page.locator("h2", { hasText: "إعادة تعيين كلمة المرور" })).toBeVisible({
      timeout: 10_000,
    });
  });

  test("login as admin succeeds straight from the Arabic page (RTL flow)", async ({ page }) => {
    await page.goto("/login");
    await page.fill('input[type="email"]', ADMIN.email);
    await page.fill('input[type="password"]', ADMIN.password);
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();
    // Role-aware landing for the admin
    await page.waitForURL("**/dashboard", { timeout: 15_000 });
    await expect(page).toHaveURL(/\/dashboard$/);
  });
});

test.describe("Login page — responsive (mobile 375px)", () => {
  test.use({ viewport: VIEWPORTS.mobile });

  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
    await page.getByText("أهلًا بعودتك").waitFor({ state: "visible", timeout: 10_000 });
  });

  test("panel fits the phone with no horizontal scroll", async ({ page }) => {
    await expectNoHorizontalOverflow(page, "login (mobile)");
    // The live panel is on-screen
    const panel = page.locator('input[type="email"]');
    const box = await panel.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
  });

  test("compact brand + register CTA appear on mobile", async ({ page }) => {
    // Desktop shows the full composition; phones get a compact brand row
    await expect(page.getByText("Jameel", { exact: true })).toBeVisible();
    // The register CTA is mobile-only (reference has none on desktop)
    const register = page.getByRole("link", { name: "إنشاء حساب" });
    await expect(register).toBeVisible();
    await register.click();
    await page.waitForURL("**/register", { timeout: 10_000 });
    await expect(page.getByText("أنشئ حسابك")).toBeVisible({ timeout: 10_000 });
  });

  test("login works on a phone viewport (full flow)", async ({ page }) => {
    await page.fill('input[type="email"]', ADMIN.email);
    await page.fill('input[type="password"]', ADMIN.password);
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();
    await page.waitForURL("**/dashboard", { timeout: 15_000 });
    await expectNoHorizontalOverflow(page, "dashboard (mobile)");
  });
});
