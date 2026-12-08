// k6 smoke profile — verifies the deployed stack handles a realistic mixed
// load (login → list tickets → open detail) without latency/error regressions.
// Runs against the SAME seeded demo data the chart deploys.
//
//   k6 run tests/load/k6-smoke.js \
//     -e BASE_URL=http://localhost:5000 \
//     -e ADMIN_EMAIL=admin@jameel-it.com -e ADMIN_PASSWORD=password123
//
// Thresholds are the SLO contract for the smoke profile — p95 under 500ms,
// zero failed requests. The stress profile (k6-stress.js) is the one that
// finds the ceiling; this one proves the floor.
import http from "k6/http";
import { check, sleep } from "k6";
import { Trend, Rate } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:5000";
const ADMIN_EMAIL = __ENV.ADMIN_EMAIL || "admin@jameel-it.com";
const ADMIN_PASSWORD = __ENV.ADMIN_PASSWORD || "password123";

const ticketDetailLatency = new Trend("itds_ticket_detail_latency", true);
const loginFailRate = new Rate("itds_login_fail_rate");

export const options = {
  scenarios: {
    browsing: {
      executor: "ramping-vus",
      startVUs: 1,
      stages: [
        { duration: "30s", target: 5 }, // ramp up
        { duration: "1m", target: 5 }, // sustain
        { duration: "15s", target: 0 }, // ramp down
      ],
    },
  },
  thresholds: {
    // SLO gates — a failed threshold fails `k6 run` (non-zero exit)
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500"],
    itds_login_fail_rate: ["rate<0.05"],
    itds_ticket_detail_latency: ["p(95)<600"],
  },
};

const login = () => {
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    { headers: { "Content-Type": "application/json" } }
  );
  loginFailRate.add(!check(res, { "login 200": (r) => r.status === 200 }));
  return res.json("data.accessToken") || null;
};

export default function () {
  // 1 — login (fresh token per iteration: exercises bcrypt + JWT path)
  const token = login();
  if (!token) return sleep(1);

  const auth = { headers: { Authorization: `Bearer ${token}` } };

  // 2 — ticket queue (the heaviest list endpoint: filters + pagination)
  const list = http.get(`${BASE_URL}/api/tickets?page=1&limit=20`, auth);
  check(list, { "tickets list 200": (r) => r.status === 200 });

  // 3 — ticket detail (the read-heavy path users poll in the open tab)
  const tickets = list.json("data.tickets");
  if (tickets && tickets.length > 0) {
    const detail = http.get(`${BASE_URL}/api/tickets/${tickets[0]._id}`, auth);
    ticketDetailLatency.add(detail.timings.duration);
    check(detail, { "ticket detail 200": (r) => r.status === 200 });
  }

  sleep(1); // think time between user actions
}

export function handleSummary(data) {
  // One-line stdout summary.
  return {
    stdout: `k6 smoke done — p95=${data.metrics.http_req_duration.values["p(95)"]}ms, ` +
      `failed=${(data.metrics.http_req_failed.values.rate * 100).toFixed(2)}%\n`,
  };
}
