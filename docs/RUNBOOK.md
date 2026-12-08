# RUNBOOK — IT Ticketing Platform (DevOps Operations Manual)

Who this is for: the person paged at 3AM (or the interviewer asking
"what happens when…"). Every alert in `deploy/helm/observability-stack`
links to a section here. Read the **Diagnostic entries** top-to-bottom
when the matching alert fires.

- [Stack map](#stack-map)
- [Diagnostic entries (alert → action)](#diagnostic-entries)
- [Deploy & rollback](#deploy--rollback)
- [Secrets & rotation](#secrets--rotation)
- [Backups & restore (MongoDB)](#backups--restore)
- [Scaling & capacity](#scaling--capacity)
- [Known limitations (be honest in interviews too)](#known-limitations)

---

## Stack map

```
GitHub push ──► CI (ci.yml, security.yml) ──► build.yml ──► images (GHCR ──► ECR)
                                                     │
                                                     ▼
Terraform (infra/terraform) ─► VPC + EKS + ECR + S3 + SSM secrets + IRSA
                                                     │
                                                     ▼
GitOps: deploy/gitops/argocd-app.yaml ─► ArgoCD ─► Helm chart (deploy/helm/it-ticketing)
                                                     │
                     ┌───────────────────────────────┼───────────────────────┐
                     ▼                               ▼                       ▼
              frontend (nginx)              backend (Express API)    mongodb (Atlas / dev in-cluster)
                     │  proxies /api + /socket.io          │  uploads → S3 (IRSA-ready)
                     ▼                                   ▼
                ingress (nginx / ALB)           Prometheus ← ServiceMonitor
                                                        │
                                            Grafana + Alertmanager + Loki
                                                    (observability-stack chart)
```

**Names to know:** namespace `itds`, release `it-ticketing`, deployments
`it-ticketing-backend` / `it-ticketing-frontend`, service
`it-ticketing-backend` (5000). Metrics endpoint: `GET :5000/metrics`.

---

## Diagnostic entries

### `ITTicketingAPIErrorRateHigh` — 5xx rate > 5%

1. **What the user sees:** intermittent 5xx on the app; possibly login failures.
2. **Scope it:** Grafana → *IT Ticketing / API (RED)* → "Error rate 4xx/5xx" +
   "p95 by route". One route or all?
   - **One route (e.g. `/api/tickets/export/csv`)** → likely a data/DB issue on
     that path. `kubectl logs` + grep the route; check MongoDB slow queries.
   - **All routes spiking together** → dependency. Check `itds_db_up` and
     `ITTicketingDBDown` (they usually fire together).
3. **Recent change?** `helm history it-ticketing -n itds` + ArgoCD sync
   history. Roll back first, debug second (see [Rollback](#deploy--rollback)).
4. **Correlate logs:** Grafana → Explore → Loki, filter
   `{namespace="itds"}` and the request-id from an error response — the app
   stamps every response with `x-request-id`.

### `ITTicketingAPILatencyP95High` — p95 > 1s

1. **Confirm the shape:** constant high (capacity/DB) vs sawtooth (GC /
   rate-limiter retry storms / cron of the SLA monitor).
2. **Top offender routes** panel → usually `/api/tickets` (text index search)
   or `/api/tickets/export/csv` (expected — heavy; consider moving to a job).
3. **Node.js health:** dashboard "Node.js process" panel — RSS climbing =
   leak; CPU pinned = hot loop; event-loop lag (`itds_process_eventloop_lag_seconds`)
   high = blocking synchronous work.
4. **Capacity:** `kubectl top pods -n itds`; if CPU near limits → raise
   limits or let the HPA breathe (check `kubectl describe hpa -n itds` —
   maxed out means raise `maxReplicas`).

### `ITTicketingDBDown` (`itds_db_up == 0`)

> Liveness is a TCP probe **by design** — pods will NOT restart here. This
> is correct behavior, not a stuck deployment.

1. **Readiness failing?** `kubectl -n itds get pods` → pods `0/1 Ready` with
   high restarts *only if* the app itself crashed — normally they're simply
   not Ready. The ingress returns 503 to new requests; keep-alive sockets
   keep serving until they drop.
2. **Where's Mongo?** `kubectl -n itds get deploy it-ticketing-mongodb`
   (dev in-cluster) vs Atlas status page (prod).
   - In-cluster: `kubectl -n itds describe pvc` (volume full?), then logs:
     `kubectl logs deploy/it-ticketing-mongodb`.
   - Atlas: check the Atlas status page + the URI's network path
     (security-group/NAT rules after a Terraform change are the classic).
3. **Recovery:** DB back → readiness recovers on the next probe (~10s) →
   traffic resumes. No restart needed. If pods ended in CrashLoopBackOff
   (mongoose connection crash bug), `kubectl rollout restart deploy/it-ticketing-backend`.

### `ITTicketingSLAMonitorStalled` — no monitor tick > 2h

The hourly SLA monitor is what escalates breaching tickets — a silent
failure here means breaches pile up unreported.

1. `sum(increase(itds_sla_monitor_runs_total[6h]))` — flat?
2. **Lock held by a dead replica?** The distributed Mongo lock
   (`lockService`) expires by TTL (1h), so a killed holder self-clears —
   but check `itds_sla_monitor_ticks_skipped_total` climbing = someone else
   is winning and not running (version skew during a rolling update).
3. Backend logs: `SLA monitor error` (err.message) — usually Mongo
   connectivity.
4. Manual kick after a fix:
   `kubectl -n itds exec deploy/it-ticketing-backend -- node -e "require('./services/slaMonitor').checkSla()"`

### `ITTicketingSLABreachSpike` — > 5 breaches/hour

Business alert, not infra. Causes: agent queue understaffed (real world),
SLA policies tightened via admin UI without notice, or a backlog import.
Check the admin dashboard queue + `SLAPolicy` changes in history, then
decide: people or policy. **No technical action.**

### `ITTicketingNoTraffic` — 15 min of zero requests

Either users can't reach you (ingress/ALB down — check `kubectl get ingress`
+ ALB health in AWS console) or Prometheus stopped scraping (check
Prometheus targets page: `up{job=~"itds.*"}`). Distinguish by hitting the
health endpoint yourself and watching `itds_http_request_duration_seconds_count`.

---

## Deploy & rollback

**Path to prod is GitOps:** merge to `main` → build.yml pushes images →
`git revert` of the ArgoCD app pin (or PR that changes
`deploy/gitops/argocd-app.yaml` `backend.image.tag`) → ArgoCD syncs.

**Rollback:**
```bash
# Option A — ArgoCD UI: app → History → Rollback (pins the app; un-pin after)
# Option B — Helm release history (if not on ArgoCD):
helm history it-ticketing -n itds
helm rollback it-ticketing <REVISION> -n itds
# Option C — Git revert of the tag pin + ArgoCD sync (auditable — preferred)
```
Zero-downtime is already handled by the chart (RollingUpdate maxUnavailable=0,
readiness probes, graceful shutdown, preStop sleep) — a rollback is a
rolling update in reverse.

**Images:** tags are `v<semver>` (release), `main-<sha>` (branch head),
`latest` (main only). Prod pins `v*` only — `:latest` in prod is a lie
you can't roll back from.

## Secrets & rotation

| Secret | Where it lives | Rotation |
|---|---|---|
| JWT_SECRET / JWT_REFRESH_SECRET | SSM `/env/itds/jwt-*` → k8s Secret `itds-jwt-<env>` | generate → `make sync-secrets` → chart checksum restarts pods; all sessions invalidate (users re-login — that's the point) |
| MongoDB URI | SSM → `itds-mongodb-<env>` | Atlas credentials rotation → update SSM → `make sync-secrets` |
| ECR push (CI) | GitHub OIDC role (no stored keys) | role policy only |
| Inbound email webhook | helm secret (chart-managed) | rotate in the email provider + helm value |

JWT rotation with **zero downtime** (dual-secret) isn't implemented — the
app takes one secret. Rotate during a quiet window; re-login is acceptable
for this app. (Documented as a known limitation — see below.)

## Backups & restore

**In-cluster/dev:** PVC on the Mongo pod is demo data — don't bother.
**Prod (Atlas):** continuous backup is the Atlas tier's feature — enable
it there; restore via Atlas snapshot, or `mongodump` if self-hosted:

```bash
# Ad-hoc dump from the pod (dev):
kubectl -n itds exec deploy/it-ticketing-mongodb -- \
  mongodump --db it-ticketing --archive > backup-$(date +%F).archive
# Restore:
kubectl -n itds exec -i deploy/it-ticketing-mongodb -- \
  mongorestore --archive < backup-2026-01-01.archive
```
**Restore drill:** actually run this quarterly on the dev cluster — a backup
you've never restored is a hope, not a backup. S3 uploads: versioning is on
(the Terraform module) → deleted attachment = delete the object *version*,
not the bucket.

## Scaling & capacity

- **HPA:** backend 3→8 pods (CPU 65% / mem 75%), frontend 2→6 (CPU 70%).
  `kubectl -n itds describe hpa` — `SCALE-UP-MAX` means raise `maxReplicas`
  in values-prod, not the node group. Nodes scale 2→5 (Terraform node group).
- **One-replica caveat (dev/PVC mode):** `uploads.storage=pvc` pins a single
  replica (RWO volume). S3 mode unlocks HPA — that's the whole reason prod
  runs S3. Don't "fix" a dev cluster's scale-up by fighting the PVC.
- **Load profile:** each browser tab = 1 socket + polling REST. 100 concurrent
  users ≈ 100 sockets + ~1 RPS of reads — comfortably one pod; the HPA is
  for spikes (morning login rush) and rolling updates.
- **Known ceiling measurements:** run `make k6-stress` against staging and
  WRITE THE NUMBERS HERE — e.g. "v1.2: p95 crosses 1s at ~35 RPS on 3 pods".

## Known limitations

Being upfront about these in an interview is a feature, not a confession:

1. **Zero-downtime secret rotation isn't possible** (single JWT secret per
   pod) — rotation = re-login event.
2. **The app's S3 client uses static keys** (zero-dep SigV4 doesn't do the
   IRSA AssumeRoleWithWebIdentity exchange). The IRSA role + SA annotation
   exist and are wired through Terraform; making the app IRSA-native is
   future work. Keys live in a k8s Secret, rotatable.
3. **SLA monitor granularity is 1h** — a breach can go undetected up to an
   hour past due. On-write due-date enforcement is future work.
4. **In-cluster MongoDB is dev/demo only** — no replica set, no auth.
5. **No P0 on-call automation** — Alertmanager receivers are stubbed to
   `null`; wiring a real receiver (Slack/PagerDuty webhook via Secret) is a
   values change, not code.
