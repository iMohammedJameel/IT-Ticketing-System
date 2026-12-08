# S3 uploads module — the bucket the app's storageService writes attachments
# to. Matches the chart's `backend.uploads.storage=s3` mode.
# Hardening: public access fully blocked, versioning (accidental-delete
# recovery), SSE-S3 at rest, lifecycle to cheaper storage classes, and NO
# bucket policy — access flows through the IRSA role (see irsa module).

terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

resource "aws_s3_bucket" "this" {
  bucket        = var.bucket_name
  force_destroy = var.force_destroy

  tags = merge(var.tags, {
    Name = var.bucket_name
  })
}

resource "aws_s3_bucket_public_access_block" "this" {
  bucket = aws_s3_bucket.this.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "this" {
  bucket = aws_s3_bucket.this.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_versioning" "this" {
  bucket = aws_s3_bucket.this.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "this" {
  bucket = aws_s3_bucket.this.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "this" {
  bucket = aws_s3_bucket.this.id

  rule {
    id     = "attachments-tiering"
    status = "Enabled"

    filter {}

    # Attachments are read-mostly after the first week — tier them.
    transition {
      days          = 90
      storage_class = "STANDARD_IA"
    }

    # Versioning guard-rail: noncurrent versions can't pile up forever.
    noncurrent_version_expiration {
      noncurrent_days = 90
    }

    # Multipart uploads aborted by a dying pod shouldn't leak storage.
    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }
}
