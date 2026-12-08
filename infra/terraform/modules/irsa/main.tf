# IRSA module — the generic pod-identity building block.
# Creates an IAM role that ONLY a specific ServiceAccount in a specific
# namespace can assume (via the cluster's OIDC provider), with whatever
# policy document is passed in.
# Used here for: the S3 uploads role. Same pattern extends to the AWS Load
# Balancer Controller (helm chart manages that one itself).

terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

data "aws_caller_identity" "current" {}

locals {
  oidc_host = replace(var.oidc_provider_url, "https://", "")
}

resource "aws_iam_role" "this" {
  name = var.role_name

  # Trust: the OIDC provider, restricted to exactly this namespace+SA
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = "sts:AssumeRoleWithWebIdentity"
      Principal = {
        Federated = var.oidc_provider_arn
      }
      Condition = {
        StringEquals = {
          "${local.oidc_host}:sub" = "system:serviceaccount:${var.namespace}:${var.service_account}"
        }
      }
    }]
  })

  tags = var.tags
}

resource "aws_iam_role_policy" "this" {
  name = "${var.role_name}-inline"
  role = aws_iam_role.this.id

  policy = var.policy_json
}
