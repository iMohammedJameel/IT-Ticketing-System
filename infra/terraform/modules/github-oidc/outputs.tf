output "role_arn" {
  description = "Set as repo variable AWS_ECR_ROLE_ARN for the build workflow"
  value       = aws_iam_role.ci_ecr_push.arn
}

output "provider_arn" {
  value = local.provider_arn
}
