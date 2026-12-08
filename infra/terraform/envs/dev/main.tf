# Dev environment — smallest credible EKS path for this stack.
# Cost shape: 2× t3.small nodes, one NAT gateway, one ECR pair, one bucket.

terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

locals {
  name_prefix = "itds-dev"
  common_tags = {
    Project     = "it-ticketing"
    Environment = "dev"
    ManagedBy   = "terraform"
    Repo        = "IT-Ticketing-System"
  }
}

# ---------------------------------------------------------------------
# Network
# ---------------------------------------------------------------------
module "vpc" {
  source = "../../modules/vpc"

  name               = local.name_prefix
  cidr               = "10.10.0.0/16"
  subnet_count       = 2
  single_nat_gateway = true # dev cost control
  tags               = local.common_tags
}

# ---------------------------------------------------------------------
# Cluster
# ---------------------------------------------------------------------
module "eks" {
  source = "../../modules/eks"

  cluster_name        = "${local.name_prefix}-eks"
  kubernetes_version  = "1.31"
  private_subnet_ids  = module.vpc.private_subnet_ids
  public_subnet_ids   = module.vpc.public_subnet_ids
  node_instance_types = ["t3.small"] # fine for the demo workload
  node_min_size       = 1
  node_desired_size   = 1
  node_max_size       = 2
  tags                = local.common_tags
}

# ---------------------------------------------------------------------
# Registries + bucket
# ---------------------------------------------------------------------
module "ecr" {
  source = "../../modules/ecr"

  name_prefix = local.name_prefix
  tags        = local.common_tags
}

module "uploads" {
  source = "../../modules/s3-uploads"

  bucket_name   = "itds-uploads-dev"
  force_destroy = true # dev only — destroy should not fight leftover objects
  tags          = local.common_tags
}

# ---------------------------------------------------------------------
# IRSA — S3 uploads role for the backend ServiceAccount
# ---------------------------------------------------------------------
module "irsa_uploads" {
  source = "../../modules/irsa"

  role_name         = "${local.name_prefix}-uploads"
  oidc_provider_arn = module.eks.oidc_provider_arn
  oidc_provider_url = module.eks.oidc_provider_url
  namespace         = "itds"
  service_account   = "it-ticketing" # the chart's default SA fullname

  policy_json = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject",
      ]
      Resource = "${module.uploads.bucket_arn}/*"
    }]
  })

  tags = local.common_tags
}

# ---------------------------------------------------------------------
# Secrets (SSM SecureString) — synced to k8s by infra/scripts/sync-secrets.sh
# ---------------------------------------------------------------------
module "secrets" {
  source = "../../modules/ssm-secrets"

  env  = "dev"
  tags = local.common_tags
}

# ---------------------------------------------------------------------
# GitHub OIDC — CI pushes images without any stored AWS keys
# ---------------------------------------------------------------------
module "github_oidc" {
  source = "../../modules/github-oidc"

  role_name       = "${local.name_prefix}-ci-ecr-push"
  github_repo     = var.github_repo
  ecr_name_prefix = local.name_prefix
  tags            = local.common_tags
}
