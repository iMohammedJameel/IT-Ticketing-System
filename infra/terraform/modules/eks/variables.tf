variable "cluster_name" {
  type = string
}

variable "kubernetes_version" {
  description = "EKS control plane version"
  type        = string
  default     = "1.31"
}

variable "private_subnet_ids" {
  description = "Private subnet ids for nodes"
  type        = list(string)
}

variable "public_subnet_ids" {
  description = "Public subnet ids for the control plane ENIs / ALBs"
  type        = list(string)
}

variable "node_instance_types" {
  type    = list(string)
  default = ["t3.medium"]
}

variable "node_min_size" {
  type    = number
  default = 2
}

variable "node_max_size" {
  type    = number
  default = 4
}

variable "node_desired_size" {
  type    = number
  default = 2
}

variable "node_disk_size" {
  description = "Worker root volume size (GB)"
  type        = number
  default     = 30
}

variable "create_oidc_provider" {
  description = "Create the OIDC provider (true on a fresh account; false if it already exists)"
  type        = bool
  default     = true
}

variable "tags" {
  type    = map(string)
  default = {}
}
