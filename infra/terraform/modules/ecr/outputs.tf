output "repository_urls" {
  description = "<acct>.dkr.ecr.<region>.amazonaws.com/<prefix>-<name>"
  value       = { for k, r in aws_ecr_repository.this : k => r.repository_url }
}

output "repository_names" {
  value = [for r in aws_ecr_repository.this : r.name]
}
