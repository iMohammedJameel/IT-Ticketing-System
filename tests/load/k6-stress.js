// k6 stress profile — finds the ceiling: where p95 crosses 1s, where the
// auth rate limiter kicks in, what ticket CREATION throughput looks like.
// NOT for CI — a capacity-planning tool you run manually against a staging
// deployment (read: the EKS dev env) and record the numbers.
//
//   k6 run tests/load/k6-stress.js -e BASE_URL=https://staging.example.com \
//     -e STAFF_EMAIL=agent.laila@example.com -e STAFF_PASSWORD=Demo@1234
//
// Watch itds_* metrics in Grafana while this runs — the whole point is
// correlating load with the application's own SLA/queue metrics.
import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Trend } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:5000";
const STAFF_EMAIL = __ENV.STAFF_EMAIL || "agent.laila@example.com";
const STAFF_PASSWORD = __ENV.STAFF_PASSWORD || "Demo@1234";

const ticketsCreated = new Counter("itds_k6_tickets_created");
const creationLatency = new Trend("itds_k6_ticket_creation_latency", true);

// Raised from the smoke profile — a login per iteration at 20 VUs would
// hit the 20-logins/15-min brute-force limiter. Stress uses a SHARED token:
// the rate limiter then only limits the one login, and the load lands on
// the actual API surface (which is what we're stress-testing).
export const options = {
  scenarios: {
    ramp_to_ceiling: {
      executor: "ramping-arrival-rate",
      startRate: 5,
      timeUnit: "1s",
      preAllocatedVUs: 10,
      maxVUs: 40,
      stages: [
        { duration: "1m", target: 20 }, // ~20 RPS
        { duration: "2m", target: 20 },
        { duration: "1m", target: 0 },
      ],
    },
  },
  thresholds: {
    // Investigation gates — loose enough to observe the ceiling, tight
    // enough to catch a pathological deployment:
    http_req_failed: ["rate<0.10"],
    http_req_duration: ["p(95)<1500"],
    itds_k6_ticket_creation_latency: ["p(95)<2000"],
  },
};

let sharedToken = null;

const loginOnce = () => {
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: STAFF_EMAIL, password: STAFF_PASSWORD }),
    { headers: { "Content-Type": "application/json" } }
  );
  check(res, { "login 200": (r) => r.status === 200 });
  return res.json("data.accessToken") || null;
};

const PRODUCTS = ["Printer", "VPN access", "Laptop", "Email sync", "Office suite", "Monitor"];

export default function () {
  if (!sharedToken) sharedToken = loginOnce();
  const auth = { headers: { Authorization: `Bearer ${sharedToken}`, "Content-Type": "application/json" } };

  // Alternate read/write like a real queue: 2 list views per 1 creation.
  if (__ITER % 3 === 0) {
    const payload = JSON.stringify({
      product: `${PRODUCTS[__ITER % PRODUCTS.length]} issue (k6)`,
      description: `Synthetic load-test ticket — iteration ${__ITER}. Safe to bulk-delete: tag "k6".`,
      category: "software",
      priority: ["low", "medium", "high"][__ITER % 3],
      company: "Burger Bon",
      tags: ["k6"],
    });
    const res = http.post(`${BASE_URL}/api/tickets`, payload, auth);
    if (check(res, { "created 201": (r) => r.status === 201 })) {
      ticketsCreated.add(1);
      creationLatency.add(res.timings.duration);
    }
  } else {
    const list = http.get(`${BASE_URL}/api/tickets?page=1&limit=50`, auth);
    check(list, { "list 200": (r) => r.status === 200 });
  }

  sleep(0.2);
}

// Cleanup hint: k6 tickets carry the "k6" tag —
//   DELETE via bulk API or: db.tickets.deleteMany({ tags: "k6" })
