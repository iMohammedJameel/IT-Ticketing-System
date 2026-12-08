variable "name_prefix" {
  description = "Repo names become <prefix>-backend / <prefix>-frontend"
  type        = string
}

variable "repository_names" {
  type    = list(string)
  default = ["backend", "frontend"]
}

variable "tags" {
  type    = map(string)
  default = {}
}
