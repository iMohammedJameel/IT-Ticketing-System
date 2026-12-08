// Metrics — Prometheus instrumentation for the API and the app's own domain
// events. Exposed at GET /metrics (and /api/metrics) in Prometheus text
// exposition format, via prom-client.
//
// Design notes (the "why"):
//   · /metrics is intentionally UNauthenticated by default — Prometheus
//     scrapes in-cluster without a JWT. The public ingress never proxies
//     /metrics (nginx only forwards /api and /socket.io), so the endpoint is
//     reachable in-cluster only. Set METRICS_BEARER_TOKEN to additionally
//     require `Authorization: Bearer <token>` on every scrape.
//   · Route labels use the Express ROUTE TEMPLATE (e.g. /api/tickets/:id),
//     not the concrete URL. Concrete URLs (24-hex ids, uuids, filenames) would
//     explode the label cardinality — the classic Prometheus footgun and a
//     cheap DoS amplifier (an attacker hammering /api/tickets/<unique-junk>
//     would create one new time series per request).
//   · Unmatched paths (404s from scanners hitting random URLs) collapse to a
//     single "/unmatched" label for the same cardinality reason.
const client = require("prom-client");

const register = new client.Registry();

// Process/runtime defaults (CPU, memory, event loop lag, GC, handles…)
// prefixed with itds_ so they are identifiable as ours in a shared setup.
client.collectDefaultMetrics({ register, prefix: "itds_" });

// ---------------------------------------------------------------------------
// HTTP RED metrics — the four golden signals minus two (traffic + latency +
// errors; saturation comes from the default process metrics + kube metrics)
// ---------------------------------------------------------------------------
const httpDuration = new client.Histogram({
  name: "itds_http_request_duration_seconds",
  help: "HTTP request duration in seconds, by method / route template / status code",
  labelNames: ["method", "route", "status_code"],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [register],
});

// ---------------------------------------------------------------------------
// Application (business) metrics — the ones that make this a DOMAIN-aware
// monitoring setup, not just a generic Node exporter.
// ---------------------------------------------------------------------------
const ticketsCreated = new client.Counter({
  name: "itds_tickets_created_total",
  help: "Tickets created since process start",
  registers: [register],
});

const slaBreaches = new client.Counter({
  name: "itds_sla_breaches_detected_total",
  help: "SLA breaches detected by the hourly SLA monitor",
  registers: [register],
});

const slaSoonWarnings = new client.Counter({
  name: "itds_sla_soon_warnings_total",
  help: "‘Breaching soon’ warnings fired by the SLA monitor (dedup is per-ticket/24h in the monitor)",
  registers: [register],
});

const slaMonitorRuns = new client.Counter({
  name: "itds_sla_monitor_runs_total",
  help: "SLA monitor ticks that actually ran (won the distributed lock)",
  registers: [register],
});

const slaMonitorSkipped = new client.Counter({
  name: "itds_sla_monitor_ticks_skipped_total",
  help: "SLA monitor ticks skipped because another replica held the lock",
  registers: [register],
});

const slaLastRun = new client.Gauge({
  name: "itds_sla_monitor_last_run_timestamp_seconds",
  help: "Unix timestamp of the last executed SLA monitor tick — flatlining means the monitor died",
  registers: [register],
});

const dbConnected = new client.Gauge({
  name: "itds_db_up",
  help: "1 when the MongoDB connection was healthy at the last probe (refreshed by /api/health, i.e. every readiness probe)",
  registers: [register],
});

const wsConnections = new client.Gauge({
  name: "itds_websocket_connections",
  help: "Currently open socket.io connections (tabs, not users)",
  registers: [register],
});

// ---------------------------------------------------------------------------
// Middleware — record every request's duration on the response 'finish'
// event (fires even for aborted requests; never throws into the response).
// ---------------------------------------------------------------------------
const httpMetricsMiddleware = (req, res, next) => {
  const start = process.hrtime.bigint();
  res.on("finish", () => {
    const seconds = Number(process.hrtime.bigint() - start) / 1e9;
    httpDuration.observe(
      { method: req.method, route: routeLabel(req, res), status_code: res.statusCode },
      seconds
    );
  });
  next();
};

// Route label strategy:
//   · matched route → the Express template ("/api" + "/tickets/:id")
//   · unmatched     → "/unmatched" (bounded cardinality — see file header)
// NOTE: routes registered with an array of paths (app.get(["/api/health",
// "/api/v1/health"])) surface req.route.path as an ARRAY — pick the variant
// that actually matched this request so the label stays truthful.
const routeLabel = (req, res) => {
  if (req.route && req.route.path && res.statusCode !== 404) {
    let tpl = req.route.path;
    if (Array.isArray(tpl)) {
      tpl = tpl.find((p) => (req.baseUrl || "") + p === req.path) || tpl[0];
    }
    return (req.baseUrl || "") + tpl;
  }
  return "/unmatched";
};

// ---------------------------------------------------------------------------
// Handler — GET /metrics (+ /api/metrics alias)
// ---------------------------------------------------------------------------
const metricsHandler = async (req, res, next) => {
  try {
    const bearer = (process.env.METRICS_BEARER_TOKEN || "").trim();
    if (bearer && req.headers.authorization !== `Bearer ${bearer}`) {
      // Evaluated per-request (not cached at boot) so a token rotation via
      // the platform layer takes effect without a code change in this file.
      return res.status(401).json({ success: false, error: { message: "Unauthorized metrics scrape" } });
    }
    res.setHeader("Content-Type", register.contentType);
    res.status(200).send(await register.metrics());
  } catch (err) {
    next(err);
  }
};

module.exports = {
  httpMetricsMiddleware,
  metricsHandler,
  register,
  // business hooks — imported where the events happen
  incTicketsCreated: () => ticketsCreated.inc(),
  recordSlaRun: ({ breached = 0, soon = 0 } = {}) => {
    slaMonitorRuns.inc();
    slaLastRun.set(Date.now() / 1000);
    if (breached) slaBreaches.inc(breached);
    if (soon) slaSoonWarnings.inc(soon);
  },
  recordSlaTickSkipped: () => slaMonitorSkipped.inc(),
  setDbConnected: (up) => dbConnected.set(up ? 1 : 0),
  incWsConnections: () => wsConnections.inc(),
  decWsConnections: () => wsConnections.dec(),
};
