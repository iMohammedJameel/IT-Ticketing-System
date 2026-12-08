# Remote state — S3 + DynamoDB locking.
# The backend block can't interpolate variables, so buckets are referenced
# via CLI flags (see infra/README.md):
#
#   terraform init \
#     -backend-config="bucket=itds-tfstate-prod" \
#     -backend-config="key=itds/prod.tfstate" \
#     -backend-config="region=us-east-1" \
#     -backend-config="dynamodb_table=itds-tfstate-locks"
#
# Create the state bucket + lock table ONCE per AWS account:
#   make tf-bootstrap   (infra/scripts/bootstrap-state.sh)

terraform {
  backend "s3" {}
}
