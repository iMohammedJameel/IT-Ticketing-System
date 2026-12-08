output "parameter_names" {
  description = "SSM parameter paths to sync into k8s Secrets"
  value = {
    jwt_secret         = "/${var.env}/itds/jwt-secret"
    jwt_refresh_secret = "/${var.env}/itds/jwt-refresh-secret"
    mongodb_uri        = var.mongodb_uri != "" ? "/${var.env}/itds/mongodb-uri" : null
  }
}
