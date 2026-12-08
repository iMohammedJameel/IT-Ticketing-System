# Prod environment — mirrors dev with production sizing and expectations:
#  · 3 control-plane-friendly nodes (t3.medium), 3-5 autoscaled
#  · one NAT gateway PER AZ (an AZ failure must not blackhole egress)
#  · uploads bucket NOT force_destroy-able
#  · MongoDB URI comes from SSM/Atlas (no in-cluster DB)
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
  name_prefix = "itds-prod"
  common_tags = {
    Project     = "it-ticketing"
    Environment = "prod"
    ManagedBy   = "terraform"
    Repo        = "IT-Ticketing-System"
  }
}

module "vpc" {
  source = "../../modules/vpc"

  name               = local.name_prefix
  cidr               = "10.20.0.0/16"
  subnet_count       = 3
  single_nat_gateway = false # AZ isolation
  tags               = local.common_tags
}

module "eks" {
  source = "../../modules/eks"

  cluster_name        = "${local.name_prefix}-eks"
  kubernetes_version  = "1.31"
  private_subnet_ids  = module.vpc.private_subnet_ids
  public_subnet_ids   = module.vpc.public_subnet_ids
  node_instance_types = ["t3.medium"]
  node_min_size       = 2
  node_desired_size   = 3
  node_max_size       = 5
  tags                = local.common_tags
}

module "ecr" {
  source = "../../modules/ecr"

  name_prefix = local.name_prefix
  tags        = local.common_tags
}

module "uploads" {
  source = "../../modules/s3-uploads"

  bucket_name = "itds-uploads-prod"
  tags        = local.common_tags
}

module "irsa_uploads" {
  source = "../../modules/irsa"

  role_name         = "${local.name_prefix}-uploads"
  oidc_provider_arn = module.eks.oidc_provider_arn
  oidc_provider_url = module.eks.oidc_provider_url
  namespace         = "itds"
  service_account   = "it-ticketing"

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

module "secrets" {
  source = "../../modules/ssm-secrets"

  env = "prod"
  # Atlas connection string — set at apply time, NOT in a file:
  #   terraform apply -var 'mongodb_uri=mongodb+srv://…'
  mongodb_uri = var.mongodb_uri
  tags        = local.common_tags
}

module "github_oidc" {
  source = "../../modules/github-oidc"

  role_name       = "${local.name_prefix}-ci-ecr-push"
  github_repo     = var.github_repo
  ecr_name_prefix = local.name_prefix
  tags            = local.common_tags
}
