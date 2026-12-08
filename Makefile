# Jameel IT Help Desk — one entrypoint for every workflow in this repo.
# Dev → test → build → deploy (kind/EKS) → observability → load-test.
#
#   make help                          # this menu

SHELL := /bin/bash
.DEFAULT_GOAL := help

# ---- Cluster / env knobs ----------------------------------------------------
ENV      ?= dev
CLUSTER  ?= itds-ci
RELEASE  ?= it-ticketing
NS       ?= itds
REGION  ?= us-east-1

BACKEND_DIR      := Backend
FRONTEND_DIR     := frontend/it-help-desk
CHART_DIR        := deploy/helm/it-ticketing
OBS_CHART_DIR    := deploy/helm/observability-stack
TF_DIR            := infra/terraform/envs/$(ENV)

# ---- Help --------------------------------------------------------------------
.PHONY: help
help: ## Show this menu
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-22s\033[0m %s\n", $$1, $$2}'

# ---- Local development --------------------------------------------------------
.PHONY: dev-backend
dev-backend: ## Run the API locally (nodemon)
	cd $(BACKEND_DIR) && cp -n .env.example .env && npm run dev

.PHONY: dev-frontend
dev-frontend: ## Run the SPA dev server (Vite)
	cd $(FRONTEND_DIR) && npm run dev

.PHONY: seed
seed: ## Seed demo data into the configured DB
	cd $(BACKEND_DIR) && npm run seed:demo

.PHONY: docker-up
docker-up: ## Full stack via docker compose (+ observability profile)
	docker compose up -d --build
	docker compose exec backend npm run seed
	@echo "→ http://localhost:3000 (app) · http://localhost:3001 (grafana) · http://localhost:9090 (prometheus)"

.PHONY: docker-down
docker-down: ## Stop the compose stack (keeps volumes)
	docker compose down

# ---- Quality ------------------------------------------------------------------
.PHONY: test
test: ## Backend unit + integration tests (159 + metrics suite, in-memory Mongo)
	cd $(BACKEND_DIR) && npm test

.PHONY: lint
lint: ## ESLint both apps
	cd $(BACKEND_DIR) && npm run lint
	cd $(FRONTEND_DIR) && npm run lint

.PHONY: e2e
e2e: ## Full-stack Playwright E2E (seeds + boots + tests)
	cd $(FRONTEND_DIR) && npm run test:e2e:full

.PHONY: k6-smoke
k6-smoke: ## k6 SLO gate against a running backend (:5000)
	k6 run tests/load/k6-smoke.js -e BASE_URL=http://localhost:5000

.PHONY: k6-stress
k6-stress: ## k6 capacity ceiling (read tests/load/README.md first)
	k6 run tests/load/k6-stress.js -e BASE_URL=http://localhost:5000

# ---- Helm / kind ---------------------------------------------------------------
.PHONY: kind-create
kind-create: ## Create a local kind cluster
	kind create cluster --name $(CLUSTER) --config deploy/kind/kind-config.yaml 2>/dev/null || kind create cluster --name $(CLUSTER)

.PHONY: kind-destroy
kind-destroy: ## Delete the kind cluster
	kind delete cluster --name $(CLUSTER)

.PHONY: helm-lint
helm-lint: ## Lint the app chart (default + dev + prod values)
	helm lint $(CHART_DIR)
	helm lint $(CHART_DIR) --values $(CHART_DIR)/values-dev.yaml
	helm lint $(CHART_DIR) --values $(CHART_DIR)/values-prod.yaml

.PHONY: helm-render
helm-render: ## Render the chart to rendered.yaml (dev values) for review
	helm template $(RELEASE) $(CHART_DIR) --values $(CHART_DIR)/values-dev.yaml > rendered.yaml
	@echo "→ rendered.yaml"

.PHONY: kind-deploy
kind-deploy: ## Build images → load into kind → helm install (dev values)
	kind create cluster --name $(CLUSTER) 2>/dev/null || true
	docker build -t it-ticketing-backend:dev $(BACKEND_DIR)
	docker build --build-arg VITE_API_URL=/api --build-arg VITE_WS_URL= \
		-t it-ticketing-frontend:dev $(FRONTEND_DIR)
	kind load docker-image it-ticketing-backend:dev --name $(CLUSTER)
	kind load docker-image it-ticketing-frontend:dev --name $(CLUSTER)
	helm upgrade --install $(RELEASE) $(CHART_DIR) \
		--values $(CHART_DIR)/values-dev.yaml \
		--set backend.image.repository=it-ticketing-backend \
		--set backend.image.tag=dev \
		--set frontend.image.repository=it-ticketing-frontend \
		--set frontend.image.tag=dev \
		-n $(NS) --create-namespace --wait
	kubectl -n $(NS) exec deploy/$(RELEASE)-backend -- npm run seed
	@echo "→ kubectl -n $(NS) port-forward svc/$(RELEASE)-frontend 8080:80 → http://localhost:8080"

.PHONY: obs-install
obs-install: ## Install the observability stack chart (Prometheus/Grafana/Loki)
	helm repo add prometheus-community https://prometheus-community.github.io/helm-charts 2>/dev/null || true
	helm repo add grafana https://grafana.github.io/helm-charts 2>/dev/null || true
	helm repo update >/dev/null
	cd $(OBS_CHART_DIR) && helm dependency update .
	helm upgrade --install observability $(OBS_CHART_DIR) -n observability --create-namespace
	helm upgrade --install $(RELEASE) $(CHART_DIR) -n $(NS) \
		--reuse-values --set serviceMonitor.enabled=true
	@echo "→ kubectl -n observability port-forward svc/observability-grafana 3000:80"

# ---- Terraform (AWS) -------------------------------------------------------------
.PHONY: tf-bootstrap
tf-bootstrap: ## One-time: S3 state bucket + DynamoDB lock table
	bash infra/scripts/bootstrap-state.sh $(ENV)

.PHONY: tf-init
tf-init: ## terraform init with remote state backend
	cd $(TF_DIR) && terraform init \
		-backend-config="bucket=itds-tfstate-$(ENV)" \
		-backend-config="key=itds/$(ENV).tfstate" \
		-backend-config="region=$(REGION)" \
		-backend-config="dynamodb_table=itds-tfstate-locks"

.PHONY: tf-plan
tf-plan: ## terraform plan
	cd $(TF_DIR) && terraform plan -out=tfplan

.PHONY: tf-apply
tf-apply: ## terraform apply (the EKS landing zone — ~15 min first run)
	cd $(TF_DIR) && terraform apply tfplan

.PHONY: tf-destroy
tf-destroy: ## Tear down the env's AWS resources
	cd $(TF_DIR) && terraform destroy

.PHONY: kubeconfig
kubeconfig: ## Point kubectl at the $(ENV) EKS cluster
	aws eks update-kubeconfig --region $(REGION) --name itds-$(ENV)-eks

.PHONY: sync-secrets
sync-secrets: ## SSM SecureString → k8s Secrets (chart's existingSecret refs)
	ENV=$(ENV) NAMESPACE=$(NS) bash infra/scripts/sync-secrets.sh

# ---- Helpers ---------------------------------------------------------------------
.PHONY: metrics
metrics: ## Dump /metrics from a running backend (:5000)
	curl -s http://localhost:5000/metrics | head -40
