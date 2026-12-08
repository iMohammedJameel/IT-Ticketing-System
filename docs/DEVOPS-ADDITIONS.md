# DevOps Additions — What Was Added & How To Use It

A summary map of everything the DevOps layer added to this repo (all
original app code and behavior preserved — see the last section).

## The layers (bottom of the stack = where to start reading)

| # | Layer | Entry point | Proof it works |
|---|---|---|---|
| 1 | **App instrumentation** | `Backend/services/metricsService.js` + `GET /metrics` | 5 new integration tests — suite now **164 passing** |
| 2 | **CI/CD** | `.github/workflows/` — ci, e2e, security, build, deploy | All YAML validated; `deploy.yml` proves the chart on a real kind cluster per release |
| 3 | **Helm chart** | `deploy/helm/it-ticketing/` (+ values-ci/dev/prod) | `helm lint` clean ×4; renders verified: 18 objects (CI), 15 (prod) |
| 4 | **GitOps** | `deploy/gitops/argocd-app.yaml` | ArgoCD Application + rollback path documented in RUNBOOK |
| 5 | **Terraform (AWS)** | `infra/terraform/` — 7 modules, envs dev+prod | `terraform validate` — 9/9 configs valid |
| 6 | **Observability** | `deploy/helm/observability-stack/` (+ local compose profile) | Full stack renders 146 objects; dashboards/alerts JSON-validated |
| 7 | **Runbook** | `docs/RUNBOOK.md` | 7 alerts → matching runbook sections |
| 8 | **Load testing** | `tests/load/k6-{smoke,stress}.js` | SLO-gated smoke + capacity stress profiles |
| 9 | **Dev UX** | `Makefile` (make help) | Every workflow one command away |

## The 30-second tour

```bash
make help                        # see everything
make test                        # 164 tests, in-memory Mongo
make kind-deploy                 # full stack on kind via the Helm chart
make obs-install                 # + Prometheus/Grafana/Loki
open http://localhost:8080       # the app (port-forward hint printed)
```

## What changed in existing files (and why)

| File | Change |
|---|---|
| `Backend/app.js` | Prometheus middleware + `GET /metrics` + DB gauge in health |
| `Backend/controller/ticket/ticketCrudController.js` | `tickets_created_total` counter hook |
| `Backend/services/slaMonitor.js` | SLA monitor metrics (runs/breaches/skipped/last-run) |
| `Backend/socket.js` | WebSocket gauge + **presence bug fix** (staff never joined the room presence broadcasts target — green dots used to go stale) |
| `Backend/package.json` | + `prom-client@15` (the only new runtime dependency) |
| `Backend/.env.example` | + `METRICS_BEARER_TOKEN` (optional scrape auth) |
| `frontend/.../Dockerfile` | build args declared as ARGs (CI can override) |
| `docker-compose.yml` | + `observability` profile (Prometheus+Grafana) |
| `.github/workflows/ci.yml` / `e2e.yml` | **rewritten — the originals contained invalid YAML (`branches: ain, master]`) and had never actually run on GitHub.** The README badges were pointing at dead workflows. |
| `README.md` | badges (now real), DevOps section, updated counts/structure |

## Honest limitations (interviewers respect these)

1. JWT secret rotation is a re-login event (single secret — no dual-key grace).
2. The app's zero-dep S3 client uses static keys; IRSA wiring exists
   (SA annotation + Terraform role) but the app itself doesn't do the
   AssumeRoleWithWebIdentity exchange yet.
3. SLA monitor granularity is 1h (breach detection can lag up to an hour).
4. In-cluster MongoDB is dev/demo only (no auth, no replica set).
5. Alertmanager receivers are stubs — wiring a real webhook is a values
   change, not code.

All five are listed in `docs/RUNBOOK.md` with the reasoning.

## What to do next (your portfolio to-do)

1. Push this to YOUR fork (keep the LICENSE/NOTICE/attribution — MIT).
2. Enable Actions, let the badges go green (they will — zero secrets needed).
3. `make tf-apply ENV=dev` once (~15 min), screenshot the EKS dashboard.
4. Install ArgoCD, `kubectl apply -f deploy/gitops/argocd-app.yaml`,
   screenshot the app synced + the Grafana dashboards.
5. Put those 3-4 screenshots in the README — the pipeline diagram is
   already there (`docs/devops-architecture.png`).
