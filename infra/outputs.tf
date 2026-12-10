output "region" {
  value = var.region
}

output "site_url" {
  value = "https://${aws_cloudfront_distribution.site.domain_name}/"
}

output "site_bucket" {
  value = aws_s3_bucket.site.id
}

output "user_pool_id" {
  value = aws_cognito_user_pool.users.id
}

output "client_id" {
  value = aws_cognito_user_pool_client.web.id
}

output "identity_pool_id" {
  value = aws_cognito_identity_pool.identities.id
}

output "data_bucket" {
  value = aws_s3_bucket.data.id
}
