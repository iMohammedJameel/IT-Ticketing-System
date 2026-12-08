# IT Help Desk — Frontend

Bilingual (Arabic-first / English) React SPA for the Jameel IT Ticketing System.
Agents and admins triage, assign, and resolve tickets; employees report issues
and track them in real time.

## Stack

- **React 19** + **Vite 8**
- **Bootstrap 5** (auto LTR/RTL build swap) + **CSS Modules**
- **Recharts** for dashboards/analytics
- **Socket.io** client for live notifications & presence
- **i18n**: hand-rolled, zero-dependency — `src/i18n/en.js` / `src/i18n/ar.js`
  with a parity check (`npm run check:i18n`)

## Getting started

```bash
npm install
cp .env.example .env      # adjust VITE_API_URL if the backend isn't on :5000
npm run dev               # http://localhost:5173
```

The backend repo lives in `../../Backend` — start it first
(`npm run dev` there, with MongoDB running).

## Scripts

| Script                  | What it does                                    |
| ----------------------- | ----------------------------------------------- |
| `npm run dev`           | Vite dev server with `/api` + `/socket.io` proxy |
| `npm run build`         | Production build (fails on Vite errors)         |
| `npm run preview`       | Serve the built bundle locally                  |
| `npm run lint`          | ESLint (0 errors required in CI)                |
| `npm run check:i18n`    | EN/AR dictionary parity check                   |
| `npx playwright test`   | E2E suite (needs backend + seeded DB, see below) |

## E2E tests

The Playwright suite (`tests/e2e/`) expects a **running backend on :5000**
seeded with `npm run seed:demo` in the backend folder (admin:
`admin@jameel-it.com` / `password123`, agent: `agent.laila@example.com` /
`Demo@1234`, user: `ahmed.hassan@example.com` / `Demo@1234`). It boots the
built app via `webServer` in `playwright.config.js`. The one-command variant
`npm run test:e2e:full` seeds + starts the backend for you.

**Suite layout (72 tests):**

| Spec | Coverage |
| ------------------ | ------------------------------------------------------ |
| `auth.spec.js` | login → dashboard → logout cycle, wrong password, route guards, role-based redirects |
| `login-page.spec.js` | the Login page itself: AR-default RTL, EN⇄AR toggle, validation errors in Arabic, password eye, remember-me, forgot/register links, mobile layout |
| `sidebar.spec.js` | role-aware items (admin/agent/user), active-route highlight, ticket badge, ≤768px drawer (hamburger/overlay/close), RTL mirroring, ≤760px-height art collapse |
| `responsive-pages.spec.js` | every page at 375/768/1280/1440 — no horizontal overflow, navbar collapse rules, drawer-at-768 vs persistent-at-1024, RTL sweeps |
| `rtl-ltr.spec.js` | language persistence, navbar language switch in place, Bootstrap LTR/RTL build swap, Arabic table headers + RTL column order |
| `tickets.spec.js` | ticket creation → list, table columns, filters, detail page tabs, ⌘K palette |
| `ui.spec.js` | dark mode, sidebar navigation, notifications dropdown, settings tabs, users page |
| `visual-pages.spec.js` | page inventory for every role (no blank pages / uncaught errors), public pages, dark-mode persistence, layout landmarks + skip-link a11y |

**Auth strategy — storage states (why no per-test UI login):** the backend
rate-limits credential routes, and `logout` bumps the user's `tokenVersion`
(invalidating every token of that account). So:

- `auth.setup.js` (the `setup` project) logs each role in **once via the API**
  and writes `tests/e2e/.auth/*.json` (gitignored). State-based specs boot
  with `test.use({ storageState })` — no login UI, no rate-limit pressure.
- Specs are split into two projects: state-based specs run first, the
  `auth-flows` specs (which log out) run **last**, so a logout can never
  invalidate the shared states mid-run.
- Login-flow specs still drive the real login form — that is their subject.

Rate-limit note for local runs: a full suite does ~10 credential POSTs
(under the default 20/15 min budget), but re-running heavy sweeps in a short
window can exhaust the global API budget (500/15 min). The local
`Backend/.env` may raise `RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_MAX` for dev
(gitignored; `.env.example` keeps production-sized defaults).

## Structure

```
src/
  api.jsx               # axios instance + 401 refresh-retry interceptor
  context/              # Auth / Theme / Notification providers
  i18n/                 # en.js, ar.js, plain.js (pre-React toasts)
  components/
    layout/             # Navbar, Sidebar, Footer
    common/             # CommandPalette, Modal, Spinner, EmptyState, …
    Dashboard/          # DashboardContent (stats, charts, tables)
  pages/                # Login, Register, Dashboard, TicketsList, Tickets,
                        # UserHome, AgentQueue, Users, KnowledgeBase,
                        # Settings, Notifications, Auth (verify/reset)
  services/             # one module per API resource
  utils/                # format, env, platform, dashboardExport
```

## Notes

- **Language**: Arabic is the default (`localStorage.app_language`), full RTL
  via `dir` attribute + Bootstrap RTL stylesheet swap; an anti-flash script in
  `index.html` applies the stored language before React mounts.
- **Roles**: `user` / `agent` / `admin` — routing is role-aware
  (admin → dashboard, agent → queue, user → home).
- **Dark mode** via `data-theme` attribute; all artwork disables itself in
  dark mode.
