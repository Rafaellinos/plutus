#!/usr/bin/env bash
set -euo pipefail

stack=${1:?Uso: bash infra/publish.sh NOME_DA_STACK REGIAO}
region=${2:?Informe a regiao da stack}
cd "$(dirname "$0")/.."

stack_output() {
  local value
  value=$(aws cloudformation describe-stacks --stack-name "$stack" --region "$region" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue | [0]" --output text)
  if [[ -z "$value" || "$value" == None ]]; then
    printf 'Saída ausente na stack: %s\n' "$1" >&2
    return 1
  fi
  printf '%s\n' "$value"
}

site_bucket=$(stack_output SiteBucket)
site_url=$(stack_output SiteUrl)
export VITE_AWS_REGION="$region"
VITE_USER_POOL_ID=$(stack_output UserPoolId)
VITE_CLIENT_ID=$(stack_output ClientId)
VITE_IDENTITY_POOL_ID=$(stack_output IdentityPoolId)
VITE_AUTH_DOMAIN=$(stack_output AuthDomain)
VITE_DATA_BUCKET=$(stack_output DataBucket)
export VITE_USER_POOL_ID VITE_CLIENT_ID VITE_IDENTITY_POOL_ID VITE_AUTH_DOMAIN VITE_DATA_BUCKET

npm run build
aws s3 sync dist/assets/ "s3://${site_bucket}/assets/" --region "$region" \
  --cache-control 'public, max-age=31536000, immutable'
aws s3 cp dist/marca.svg "s3://${site_bucket}/marca.svg" --region "$region" \
  --content-type image/svg+xml --cache-control 'no-cache'
aws s3 cp dist/index.html "s3://${site_bucket}/index.html" --region "$region" \
  --content-type 'text/html; charset=utf-8' --cache-control 'no-cache'
printf 'Site: %s\n' "$site_url"
