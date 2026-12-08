output "cluster_name" {
  value = module.eks.cluster_name
}

output "cluster_region" {
  value = data.aws_region.current.name
}

output "kubeconfig_command" {
  description = "Get kubeconfig credentials after apply"
  value       = "aws eks update-kubeconfig --region ${data.aws_region.current.name} --name ${module.eks.cluster_name}"
}

output "ecr_urls" {
  description = "Image repositories — set global.imageRegistry / image.repository in the Helm chart"
  value       = module.ecr.repository_urls
}

output "uploads_bucket" {
  value = module.uploads.bucket_name
}

output "irsa_uploads_role_arn" {
  description = "Chart: backend.serviceAccount.annotations['eks.amazonaws.com/role-arn']"
  value       = module.irsa_uploads.role_arn
}

output "github_oidc_role_arn" {
  description = "CI: repo variable AWS_ECR_ROLE_ARN (with IMAGE_REGISTRY=ecr)"
  value       = module.github_oidc.role_arn
}

output "secrets" {
  description = "SSM parameter paths to sync into k8s Secrets"
  value       = module.secrets.parameter_names
}
