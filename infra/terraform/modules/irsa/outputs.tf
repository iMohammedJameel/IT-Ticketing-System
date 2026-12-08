output "role_arn" {
  description = "Annotate the ServiceAccount with eks.amazonaws.com/role-arn=<arn>"
  value       = aws_iam_role.this.arn
}
