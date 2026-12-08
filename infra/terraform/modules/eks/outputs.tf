output "cluster_name" {
  value = aws_eks_cluster.this.name
}

output "cluster_endpoint" {
  value = aws_eks_cluster.this.endpoint
}

output "cluster_certificate_authority" {
  value     = aws_eks_cluster.this.certificate_authority[0].data
  sensitive = true
}

output "oidc_provider_arn" {
  description = "IRSA trust root — pass into irsa modules"
  value       = local.oidc_provider_arn
}

output "oidc_provider_url" {
  value = local.oidc_provider_url
}

output "kms_key_arn" {
  description = "KMS CMK encrypting Kubernetes secrets at rest"
  value       = aws_kms_key.eks.arn
}
