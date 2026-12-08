/*! Jameel IT — Help Desk & Ticketing Platform
 * © 2026 Mohammed Jameel · https://imohammedjameel.github.io/ · MIT License
 * Attribution notice — keep intact when copying/modifying (see LICENSE + NOTICE)
 * Signature: JMLIT-4FC9A6FEFD */
// Shared helpers for the E2E suite.
// The backend must run on localhost:5000 with a seeded DB
// (cd Backend && npm run seed:demo).
//
// AUTH STRATEGY: role storage states are created ONCE per run by
// auth.setup.js (the Playwright storageState pattern). Specs that do not
// test the login flow itself declare `test.use({ storageState: STATE.x })`
// and call arrive() — no UI login, no credential-rate-limit pressure.
// Login-flow specs (auth.spec.js / login-page.spec.js) keep the real UI
// login because that IS what they verify.

import { expect } from "@playwright/test";
import { fileURLToPath } from "node:url";

// Seeded accounts (Backend/seedUsers.js)
export const ADMIN = { email: "admin@jameel-it.com", password: "password123", landing: "/dashboard" };
export const AGENT = { email: "agent.laila@example.com", password: "Demo@1234", landing: "/queue" };
export const USER = { email: "ahmed.hassan@example.com", password: "Demo@1234", landing: "/home" };

// Storage-state files written by auth.setup.js (roles × language).
export const STATE = {
  admin: fileURLToPath(new URL("./.auth/admin.json", import.meta.url)),
  adminArabic: fileURLToPath(new URL("./.auth/admin-ar.json", import.meta.url)),
  agent: fileURLToPath(new URL("./.auth/agent.json", import.meta.url)),
  user: fileURLToPath(new URL("./.auth/user.json", import.meta.url)),
};

// Viewports used across the responsive suites (match the app's CSS
// breakpoints: drawer sidebar at ≤768, search trigger hidden at ≤480).
export const VIEWPORTS = {
  mobile: { width: 375, height: 667 },
  tablet: { width: 768, height: 1024 },
  laptop: { width: 1280, height: 800 },
  desktop: { width: 1440, height: 900 },
};

/**
 * Boot the app with a storage state already applied (test.use at the
 * describe level). "/" re-routes to the role-aware landing automatically.
 */
export async function arrive(page, landing) {
  await page.goto("/");
  await page.waitForURL(`**${landing}`, { timeout: 15_000 });
}

/**
 * Responsive-design invariant: the page must not scroll horizontally
 * (document + body). 1px of tolerance for sub-pixel rounding.
 */
export async function expectNoHorizontalOverflow(page, label = "") {
  const overflow = await page.evaluate(() => {
    const de = document.documentElement;
    const widest = Math.max(de.scrollWidth, document.body?.scrollWidth || 0);
    return widest - de.clientWidth;
  });
  expect(overflow, `horizontal overflow on ${label || page.url()}`).toBeLessThanOrEqual(1);
}

/**
 * The sidebar drawer's X position (px) — used to assert off-canvas state.
 * LTR closed ≈ -238 (translateX(-100%)); RTL closed ≈ viewport width;
 * open ≈ 0 (LTR) / viewport-238 (RTL). Returns null when not rendered.
 */
export async function sidebarX(page) {
  return page.evaluate(() => {
    const el = document.querySelector("aside.app-sidebar");
    if (!el) return null;
    return el.getBoundingClientRect().x;
  });
}
