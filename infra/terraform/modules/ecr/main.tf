# ECR module — image registries for backend + frontend.
# scan_on_push pairs with the CI Trivy gate (registry-side belt to the CI
# suspenders); the lifecycle policy expires untagged images so repos don't
# grow unbounded from per-sha tags.
#
# Tags are MUTABLE on purpose: CI pushes :latest (and :main-<sha>) on every
# merge — IMMUTABLE tags would reject those pushes. Releases are still
# immutable in practice (each v-tag is pushed exactly once).

terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

resource "aws_ecr_repository" "this" {
  for_each = toset(var.repository_names)

  name                 = "${var.name_prefix}-${each.value}"
  image_tag_mutability = "MUTABLE"
  force_delete         = true # terraform destroy on a dev env shouldn't fail on non-empty repos

  image_scanning_configuration {
    scan_on_push = true
  }

  tags = merge(var.tags, {
    Name = "${var.name_prefix}-${each.value}"
  })
}

resource "aws_ecr_lifecycle_policy" "this" {
  for_each = aws_ecr_repository.this

  repository = each.value.name

  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Expire untagged images older than 30 days"
        selection = {
          tagStatus   = "untagged"
          countType   = "sinceImagePushed"
          countUnit   = "days"
          countNumber = 30
        }
        action = { type = "expire" }
      },
      {
        rulePriority = 2
        description  = "Keep only the 15 most recent tagged images per repo"
        selection = {
          tagStatus   = "any"
          countType   = "imageCountMoreThan"
          countNumber = 15
        }
        action = { type = "expire" }
      },
    ]
  })
}
