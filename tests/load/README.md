# Load tests (k6)

Two profiles with different jobs:

| File | Job | When |
|---|---|---|
| `k6-smoke.js` | SLO gate — p95 < 500ms, <1% failures, ramping 1→5→1 VUs | after any deploy (works in CI too) |
| `k6-stress.js` | Capacity ceiling — ramping-arrival-rate to ~20 RPS, mixed read/write + ticket creation | manually, against the dev/staging cluster |

Run (against a port-forward or local compose):

```bash
# local: docker compose up -d --build && docker compose exec backend npm run seed
k6 run tests/load/k6-smoke.js -e BASE_URL=http://localhost:5000

# against the kind/EKS deployment:
kubectl -n itds port-forward svc/it-ticketing-backend 5000:5000
k6 run tests/load/k6-smoke.js -e BASE_URL=http://localhost:5000 \
  -e ADMIN_EMAIL=admin@jameel-it.com -e ADMIN_PASSWORD=password123
```

What to watch while a stress run is going (Grafana → "IT Ticketing" folder):

- **API (RED)** dashboard — request rate by route climbing, p95 curve
- **Business & SLA** dashboard — `itds_tickets_created_total` rate matching
  the k6 counter, WebSocket connections flat (k6 doesn't open sockets —
  that gap is expected: UI users add ~1 WS conn each)
- k6's own `itds_k6_ticket_creation_latency` vs the server's histogram
  `itds_http_request_duration_seconds` for `POST /api/tickets` — client-side
  vs server-side latency tell different halves of the story

Cleanup after a stress run (tickets carry the `k6` tag):

```bash
# via the admin bulk endpoint (auth token required) or directly:
docker compose exec mongo mongosh it-ticketing --eval \
  'db.tickets.deleteMany({ tags: "k6" })'
```
