/*! Jameel IT — Help Desk & Ticketing Platform
 * © 2026 Mohammed Jameel · https://imohammedjameel.github.io/ · MIT License
 * Attribution notice — keep intact when copying/modifying (see LICENSE + NOTICE)
 * Signature: JMLIT-4FC9A6FEFD */
// Playwright config — runs E2E tests against the Vite preview server.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000, // headroom for slow boxes — a transient sandbox hiccup once hung a goto for the default 30s while the server kept serving
  fullyParallel: false, // sequential — tests share the same backend DB
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: "html",
  use: {
    baseURL: "http://localhost:4173",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    // ── Auth setup — storageState files, once per run (see auth.setup.js
    // for why the UI-login-per-test pattern had to go: backend credential
    // rate limits). Login/flow specs then re-use these states.
    {
      name: "setup",
      testMatch: /auth\.setup\.js/,
    },
    // ── State-based specs — everything EXCEPT the login/logout flows.
    // Runs FIRST so its admin contexts are alive for the whole phase:
    // the backend bumps tokenVersion on logout, which invalidates every
    // token of that account — if the logout spec ran mid-suite it would
    // kill the shared storage states (exactly what happened before this
    // split existed: admin sweeps failed right after auth.spec logged out).
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
      testIgnore: /tests\/e2e\/(auth|login-page)\.spec\.js/,
    },
    // ── Login-flow specs — LAST, by dependency. auth.spec logs the admin
    // out (by design — that is the flow under test), which is harmless
    // here because no state-based spec runs after it.
    {
      name: "auth-flows",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["chromium"],
      testMatch: /tests\/e2e\/(auth|login-page)\.spec\.js/,
    },
  ],
  webServer: {
    command: "npm run build && npm run preview",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 60000,
  },
});
