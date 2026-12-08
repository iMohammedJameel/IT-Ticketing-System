// Integration — Prometheus /metrics endpoint.
// Verifies the exposition is scrapeable and that HTTP traffic actually lands
// in the histogram with ROUTE TEMPLATE labels (not concrete URLs — cardinality
// safety, see services/metricsService.js).
//
// Same boot pattern as the other integration suites: stub socket.io + the SLA
// monitor, then require the app inside beforeAll (after tests/setup.js has
// provided the in-memory Mongo + env).
import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";

let app;

beforeAll(() => {
  // Stub socket.io so initSocket doesn't try to attach to a real server
  const socketIo = require("socket.io");
  socketIo.Server = class {
    constructor() {
      this.use = () => this;
      this.on = () => this;
      this.to = () => ({ emit: () => {} });
    }
  };
  // Stub the SLA monitor so it doesn't fire during tests
  const slaMonitor = require("../../services/slaMonitor");
  slaMonitor.startSlaMonitor = () => {};
  slaMonitor.stopSlaMonitor = () => {};

  app = require("../../app");
});

describe("GET /metrics (Prometheus exposition)", () => {
  it("exposes the scrape endpoint without auth by default", async () => {
    const res = await request(app).get("/metrics");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/plain/);
    // Default process metrics are present with our prefix
    expect(res.text).toContain("itds_process_");
    // HELP/TYPE lines — valid Prometheus text format
    expect(res.text).toMatch(/^# HELP /m);
    expect(res.text).toMatch(/^# TYPE /m);
  });

  it("counts HTTP requests under route-template labels", async () => {
    // Generate traffic against a KNOWN route first
    await request(app).get("/api/health");
    const res = await request(app).get("/metrics");

    expect(res.status).toBe(200);
    expect(res.text).toContain("itds_http_request_duration_seconds");
    // The route label must be the template, never the concrete URL
    expect(res.text).toContain('route="/api/health"');
  });

  it("collapses unmatched (404) paths into a bounded label", async () => {
    // A scanner-style hit on a random path must NOT become its own series
    await request(app).get(`/wp-admin-${Math.random().toString(36).slice(2)}`);
    const res = await request(app).get("/metrics");

    expect(res.status).toBe(200);
    expect(res.text).toContain('route="/unmatched"');
  });

  it("exposes the business metric families", async () => {
    const res = await request(app).get("/metrics");

    // Domain metrics — the point of instrumenting the app itself
    expect(res.text).toContain("itds_tickets_created_total");
    expect(res.text).toContain("itds_sla_breaches_detected_total");
    expect(res.text).toContain("itds_websocket_connections");
    expect(res.text).toContain("itds_db_up");
  });

  it("marks db_up=1 after a healthy /api/health probe", async () => {
    await request(app).get("/api/health");
    const res = await request(app).get("/metrics");

    expect(res.text).toMatch(/itds_db_up 1(\.0)?/);
  });
});
