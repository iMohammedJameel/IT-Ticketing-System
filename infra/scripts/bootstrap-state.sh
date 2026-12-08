#!/usr/bin/env bash
# Bootstrap the Terraform REMOTE STATE backend — run ONCE per AWS account:
#   make tf-bootstrap
#
# Creates:
#   · S3 bucket itds-tfstate-<env>  (versioned, encrypted, public-access-blocked)
#   · DynamoDB table itds-tfstate-locks (state locking + consistency)
#
# Then terraform init -backend-config=… (see envs/*/backend.tf) targets them.
set -euo pipefail

ENV="${1:-dev}"
REGION="${AWS_REGION:-us-east-1}"
BUCKET="itds-tfstate-${ENV}"
TABLE="itds-tfstate-locks"

echo "→ creating state bucket ${BUCKET} (${REGION})"
aws s3api create-bucket --bucket "${BUCKET}" --region "${REGION}" 2>/dev/null \
  || echo "  bucket exists — continuing"
aws s3api put-bucket-versioning --bucket "${BUCKET}" --versioning-configuration Status=Enabled
aws s3api put-bucket-encryption --bucket "${BUCKET}" \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
aws s3api put-public-access-block --bucket "${BUCKET}" \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

echo "→ creating lock table ${TABLE}"
aws dynamodb create-table \
  --table-name "${TABLE}" \
  --attribute-definitions AttributeName=LockID,AttributeType=S \
  --key-schema AttributeName=LockID,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST \
  --region "${REGION}" 2>/dev/null \
  || echo "  table exists — continuing"

echo
echo "State backend ready. Next:"
echo "  cd infra/terraform/envs/${ENV}"
echo "  terraform init \\"
echo "    -backend-config=\"bucket=${BUCKET}\" \\"
echo "    -backend-config=\"key=itds/${ENV}.tfstate\" \\"
echo "    -backend-config=\"region=${REGION}\" \\"
echo "    -backend-config=\"dynamodb_table=${TABLE}\""
