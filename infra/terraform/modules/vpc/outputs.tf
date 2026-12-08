output "vpc_id" {
  description = "VPC id"
  value       = aws_vpc.this.id
}

output "public_subnet_ids" {
  description = "Public subnets — ALB targets (kubernetes.io/role/elb)"
  value       = aws_subnet.public[*].id
}

output "private_subnet_ids" {
  description = "Private subnets — worker nodes (kubernetes.io/role/internal-elb)"
  value       = aws_subnet.private[*].id
}

output "vpc_cidr" {
  value = aws_vpc.this.cidr_block
}
