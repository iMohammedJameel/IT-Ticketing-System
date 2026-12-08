# GitHub OIDC module — the role CI (build.yml "mirror-to-ecr" job) assumes
# via GitHub's OIDC provider. NO long-lived AWS access keys in any secret.
#
# AWS allows ONE OIDC provider per URL account-wide. On a fresh account
# `create_provider = true` creates it; if your account already federates
# GitHub, set create_provider=false and pass existing_provider_arn.

terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

locals {
  github_oidc_url   = "https://token.actions.githubusercontent.com"
  github_oidc_hosts = replace(local.github_oidc_url, "https://", "")
}

resource "aws_iam_openid_connect_provider" "github" {
  count = var.create_provider ? 1 : 0

  url             = local.github_oidc_url
  client_id_list  = ["sts.amazonaws.com"]
  thumbprint_list = ["6938fd4d2babd633296265ee4e920c3e5c0f4072"] # GitHub's published thumbprint

  tags = var.tags
}

data "aws_iam_openid_connect_provider" "existing" {
  count = var.create_provider ? 0 : 1

  url = local.github_oidc_url
}

locals {
  provider_arn = var.create_provider ? aws_iam_openid_connect_provider.github[0].arn : data.aws_iam_openid_connect_provider.existing[0].arn
}

resource "aws_iam_role" "ci_ecr_push" {
  name                 = var.role_name
  max_session_duration = 3600

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = "sts:AssumeRoleWithWebIdentity"
      Principal = {
        Federated = local.provider_arn
      }
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
        }
        # THE gate: only this repository, from main / release env / v-tags.
        StringLike = {
          "token.actions.githubusercontent.com:sub" = [
            "repo:${var.github_repo}:ref:refs/heads/main",
            "repo:${var.github_repo}:environment:release",
            "repo:${var.github_repo}:ref:refs/tags/v*",
          ]
        }
      }
    }]
  })

  tags = var.tags
}

# Push-only ECR access for the app repositories.
resource "aws_iam_role_policy" "ecr_push" {
  name = "ecr-push"
  role = aws_iam_role.ci_ecr_push.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = [
        "ecr:GetAuthorizationToken", # zero-resource action — must be "*"
        "ecr:BatchCheckLayerAvailability",
        "ecr:CompleteLayerUpload",
        "ecr:InitiateLayerUpload",
        "ecr:PutImage",
        "ecr:UploadLayerPart",
      ]
      # Push scoped to exactly the two app repos this role is meant to fill.
      Resource = [
        "arn:aws:ecr:*:${data.aws_caller_identity.current.account_id}:repository/${var.ecr_name_prefix}-backend",
        "arn:aws:ecr:*:${data.aws_caller_identity.current.account_id}:repository/${var.ecr_name_prefix}-frontend",
      ]
    }]
  })
}

data "aws_caller_identity" "current" {}
