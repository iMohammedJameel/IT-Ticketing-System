/*! Jameel IT — Help Desk & Ticketing Platform
 * © 2026 Mohammed Jameel · https://imohammedjameel.github.io/ · MIT License
 * Attribution notice — keep intact when copying/modifying (see LICENSE + NOTICE)
 * Signature: JMLIT-4FC9A6FEFD */
// E2E AUTH SETUP — the canonical Playwright storageState pattern.
// WHY: the backend rate-limits credential routes (express-rate-limit,
// AUTH_RATE_LIMIT_MAX per 15 min per IP). A suite where every test logs in
// through the UI blows through that budget (one run = ~40 logins) and the
// tail of the suite fails with 429 "Too many attempts" — exactly what
// happened before this file existed.
// Here we authenticate each role ONCE via the API and persist the
// localStorage state (token + refreshToken + user + language); every
// non-login test then reuses a state file via `test.use({ storageState })`.
// Login-flow tests (auth.spec.js / login-page.spec.js) still drive the
// real UI — that is their subject.
import { test as setup, expect } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const AUTH_DIR = fileURLToPath(new URL("./.auth", import.meta.url));
const APP_ORIGIN = "http://localhost:4173";
const API = "http://localhost:5000";

// role file → seeded account + UI language baked into the state
// ("en" boots the app LTR/English, "ar" boots it RTL/Arabic).
const ROLES = [
  { file: "admin.json", email: "admin@jameel-it.com", password: "password123", lang: "en" },
  { file: "admin-ar.json", email: "admin@jameel-it.com", password: "password123", lang: "ar" },
  { file: "agent.json", email: "agent.laila@example.com", password: "Demo@1234", lang: "en" },
  { file: "user.json", email: "ahmed.hassan@example.com", password: "Demo@1234", lang: "en" },
];

setup("authenticate every role once and save storage state", async ({ request }) => {
  mkdirSync(AUTH_DIR, { recursive: true });

  for (const role of ROLES) {
    const res = await request.post(`${API}/api/auth/login`, {
      data: { email: role.email, password: role.password },
    });
    expect(res.ok(), `login ${role.email} → ${res.status()}`).toBe(true);
    const body = await res.json();
    const { token, refreshToken, user } = body.data;

    const state = {
      cookies: [],
      origins: [
        {
          origin: APP_ORIGIN,
          localStorage: [
            { name: "token", value: token },
            { name: "refreshToken", value: refreshToken },
            { name: "user", value: JSON.stringify(user) },
            { name: "app_language", value: role.lang },
          ],
        },
      ],
    };
    writeFileSync(join(AUTH_DIR, role.file), JSON.stringify(state, null, 2));
  }
});
