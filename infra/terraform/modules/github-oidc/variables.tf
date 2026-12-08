variable "role_name" {
  type = string
}

variable "github_repo" {
  description = "owner/repo — the ONLY repository allowed to assume the role"
  type        = string
}

variable "ecr_name_prefix" {
  description = "ECR repos this role may push to (prefix-backend / prefix-frontend)"
  type        = string
}

variable "create_provider" {
  description = "Create the GitHub OIDC provider (fresh account). false = pass existing via lookup"
  type        = bool
  default     = true
}

variable "tags" {
  type    = map(string)
  default = {}
}
