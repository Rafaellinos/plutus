#!/usr/bin/env bash
set -euo pipefail

# Builds the site with the IDs from the Terraform outputs and uploads it.
cd "$(dirname "$0")/.."

tf_output() {
  terraform -chdir=infra output -raw "$1"
}

region=$(tf_output region)
site_bucket=$(tf_output site_bucket)
site_url=$(tf_output site_url)
export VITE_AWS_REGION="$region"
VITE_USER_POOL_ID=$(tf_output user_pool_id)
VITE_CLIENT_ID=$(tf_output client_id)
VITE_IDENTITY_POOL_ID=$(tf_output identity_pool_id)
VITE_DATA_BUCKET=$(tf_output data_bucket)
export VITE_USER_POOL_ID VITE_CLIENT_ID VITE_IDENTITY_POOL_ID VITE_DATA_BUCKET

npm run build
aws s3 sync dist/assets/ "s3://${site_bucket}/assets/" --region "$region" --only-show-errors \
  --cache-control 'public, max-age=31536000, immutable'
aws s3 cp dist/marca.svg "s3://${site_bucket}/marca.svg" --region "$region" --only-show-errors \
  --content-type image/svg+xml --cache-control 'no-cache'
aws s3 cp dist/index.html "s3://${site_bucket}/index.html" --region "$region" --only-show-errors \
  --content-type 'text/html; charset=utf-8' --cache-control 'no-cache'
# Do not print resource addresses in CI: logs of a public repository are public.
if [[ -n ${CI:-} ]]; then
  printf 'Site publicado.\n'
else
  printf 'Site: %s\n' "$site_url"
fi
