# SSM secrets module — JWT secrets + MongoDB URI as SSM SecureString
# parameters. The k8s Secrets the chart consumes are synced from these by
# infra/scripts/sync-secrets.sh (or External Secrets Operator — see README).
#
# NOTE (honest caveat): values generated here live in Terraform state —
# keep the state bucket locked down (envs/*/backend.tf provisions it
# encrypted). For anything regulated, generate secrets OUTSIDE Terraform
# and write SSM directly; this module is the pragmatic portfolio-grade
# middle ground, not a vault.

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

resource "random_password" "jwt_secret" {
  length  = 48
  special = false # hex-ish base62 — avoids quoting surprises anywhere downstream
}

resource "random_password" "jwt_refresh_secret" {
  length  = 48
  special = false
}

resource "aws_ssm_parameter" "jwt_secret" {
  name  = "/${var.env}/itds/jwt-secret"
  type  = "SecureString"
  value = random_password.jwt_secret.result

  tags = var.tags
}

resource "aws_ssm_parameter" "jwt_refresh_secret" {
  name  = "/${var.env}/itds/jwt-refresh-secret"
  type  = "SecureString"
  value = random_password.jwt_refresh_secret.result

  tags = var.tags
}

resource "aws_ssm_parameter" "mongodb_uri" {
  count = var.mongodb_uri != "" ? 1 : 0

  name  = "/${var.env}/itds/mongodb-uri"
  type  = "SecureString"
  value = var.mongodb_uri

  tags = var.tags
}
