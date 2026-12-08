variable "name" {
  description = "VPC name prefix"
  type        = string
}

variable "cidr" {
  description = "VPC CIDR block"
  type        = string
  default     = "10.0.0.0/16"
}

variable "subnet_count" {
  description = "Subnets per tier (public + private), each in a distinct AZ"
  type        = number
  default     = 2
}

variable "single_nat_gateway" {
  description = "One NAT gateway (dev cost control) vs one per AZ (prod isolation)"
  type        = bool
  default     = true
}

variable "tags" {
  description = "Extra tags applied to every resource"
  type        = map(string)
  default     = {}
}
