# AWS Infrastructure — Terraform

Provisions the EKS landing zone the Helm chart deploys into:

| Module | What it creates |
|---|---|
| `modules/vpc` | VPC, public/private subnets (ALB discovery tags), IGW, NAT gateways |
| `modules/eks` | EKS control plane + managed node group, core add-ons (vpc-cni/coredns/kube-proxy), **KMS envelope encryption for cluster secrets**, cluster OIDC provider (IRSA root) |
| `modules/ecr` | `itds-<env>-backend` / `itds-<env>-frontend` repos — scan-on-push + lifecycle policies |
| `modules/s3-uploads` | Attachments bucket — versioning, SSE, lifecycle tiering, public-access blocked |
| `modules/irsa` | Generic pod-identity role (used for the S3 uploads role) |
| `modules/ssm-secrets` | JWT secrets + Mongo URI as SSM SecureStrings |
| `modules/github-oidc` | CI role — GitHub Actions pushes to ECR **without any stored AWS keys** |

Two environments: `envs/dev` (t3.small ×1, single NAT, force-destroy bucket)
and `envs/prod` (t3.medium ×3, NAT per AZ, separate CIDR).

## Layout

```
infra/terraform/
├── modules/          # reusable building blocks (env-agnostic)
├── envs/dev/        # composition for the dev landing zone
├── envs/prod/       # composition for prod (separate state)
infra/scripts/
├── bootstrap-state.sh  # create the S3+DynamoDB state backend (once)
└── sync-secrets.sh    # SSM SecureString → k8s Secret sync
```

## Lifecycle

```bash
# 0. One-time: state backend (per account/env) + GitHub OIDC note below
make tf-bootstrap ENV=dev

# 1. Plan / apply the dev landing zone
make tf-init  ENV=dev      # terraform init with backend-config
make tf-plan  ENV=dev
make tf-apply ENV=dev

# 2. Point kubectl at the cluster
aws eks update-kubeconfig --region us-east-1 --name itds-dev-eks

# 3. Sync SSM secrets into the namespace
make sync-secrets ENV=dev NAMESPACE=itds

# 4. Deploy the app (Helm — see deploy/helm/it-ticketing)
helm upgrade --install it-ticketing deploy/helm/it-ticketing \
  -f deploy/helm/it-ticketing/values-dev.yaml -n itds --create-namespace
```

## Wiring into CI + the chart (dev outputs)

| Terraform output | Consumer |
|---|---|
| `ecr_urls` | build.yml ECR mirror (`IMAGE_REGISTRY=ecr` repo variable) |
| `github_oidc_role_arn` | build.yml `AWS_ECR_ROLE_ARN` repo variable (OIDC — no keys) |
| `irsa_uploads_role_arn` | values.yaml `backend.serviceAccount.annotations` |
| `uploads_bucket` | values.yaml `backend.uploads.s3.bucket` |
| `secrets` | `make sync-secrets` → chart `existingSecret` references |

## MongoDB on AWS — the honest options

This app needs a real MongoDB; EKS doesn't ship one. In increasing order of
cost/robustness:

1. **In-cluster demo DB** (`mongodb.enabled=true` in the chart) — dev/kind only.
2. **Atlas shared tier** (free M0 → M10) — `mongodb+srv://` URI into SSM
   (`terraform apply -var 'mongodb_uri=…'`), network via Atlas IP allowlist or
   VPC peering. This is what the demo path uses.
3. **Dedicated Atlas cluster in the VPC** (private endpoint + peering — M10+,
   provider `mongodb/mongodbatlas` exists if you want it managed here too).
4. **DocumentDB** — Mongo-*compatible*, NOT MongoDB: the app uses the
   `$text` search + transactions paths that DocumentDB doesn't fully honor.
   Viable with code changes; documented as a known trade-off, not silently.

## GitHub OIDC (CI → ECR with zero stored keys)

`modules/github-oidc` creates the role CI assumes. If the account already has
a GitHub OIDC provider, set `create_provider=false` on the module (one provider
per URL is allowed account-wide).

## Cost reality check

Dev stack ≈ EKS control plane ($0.10/h) + 1× t3.small + 1 NAT (~$32/mo) —
destroy with `make tf-destroy ENV=dev` when not demoing.
