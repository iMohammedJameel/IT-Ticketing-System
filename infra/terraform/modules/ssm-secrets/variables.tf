variable "env" {
  description = "Environment slug — SSM paths become /<env>/itds/*"
  type        = string
}

variable "mongodb_uri" {
  description = "MongoDB connection string (Atlas). Empty = don't create the parameter (use the in-cluster dev DB)"
  type        = string
  default     = ""
}

variable "tags" {
  type    = map(string)
  default = {}
}
