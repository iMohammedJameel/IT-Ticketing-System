#!/usr/bin/env bash
# Sync SSM SecureString parameters → k8s Secrets consumed by the Helm chart.
#   make sync-secrets ENV=dev NAMESPACE=itds
#
# Creates/updates:
#   itds-jwt-<env>     (jwt-secret, jwt-refresh-secret)
#   itds-mongodb-<env> (mongodb-uri) — only when the SSM parameter exists
#
# The production-grade path is External Secrets Operator (kubernetes-external-secrets)
# pointing at SSM/Secrets Manager — this script is the zero-operator-apps
# equivalent that keeps the demo cluster dependency-free.
set -euo pipefail

ENV="${ENV:-dev}"
NAMESPACE="${NAMESPACE:-itds}"
REGION="${AWS_REGION:-us-east-1}"

JWT_SECRET=$(aws ssm get-parameter --name "/${ENV}/itds/jwt-secret" \
  --with-decryption --query Parameter.Value --output text --region "${REGION}")
JWT_REFRESH=$(aws ssm get-parameter --name "/${ENV}/itds/jwt-refresh-secret" \
  --with-decryption --query Parameter.Value --output text --region "${REGION}")

kubectl -n "${NAMESPACE}" create secret generic "itds-jwt-${ENV}" \
  --from-literal="jwt-secret=${JWT_SECRET}" \
  --from-literal="jwt-refresh-secret=${JWT_REFRESH}" \
  --dry-run=client -o yaml | kubectl apply -f -

if URI=$(aws ssm get-parameter --name "/${ENV}/itds/mongodb-uri" \
  --with-decryption --query Parameter.Value --output text --region "${REGION}" 2>/dev/null); then
  kubectl -n "${NAMESPACE}" create secret generic "itds-mongodb-${ENV}" \
    --from-literal="mongodb-uri=${URI}" \
    --dry-run=client -o yaml | kubectl apply -f -
  echo "✓ synced itds-mongodb-${ENV}"
fi

echo "✓ synced itds-jwt-${ENV}"
echo "  chart wiring: backend.jwt.existingSecret=itds-jwt-${ENV} / backend.mongodb.existingSecret=itds-mongodb-${ENV}"
