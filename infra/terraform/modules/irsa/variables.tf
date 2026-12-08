variable "role_name" {
  type = string
}

variable "oidc_provider_arn" {
  description = "From the eks module output"
  type        = string
}

variable "oidc_provider_url" {
  description = "From the eks module output"
  type        = string
}

variable "namespace" {
  type = string
}

variable "service_account" {
  type = string
}

variable "policy_json" {
  description = "IAM policy document (JSON) the role carries"
  type        = string
}

variable "tags" {
  type    = map(string)
  default = {}
}
