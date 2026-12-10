output "region" {
  value = var.region
}

output "site_url" {
  value = "https://${var.domain}/"
}

# Records to create by hand in Cloudflare (see README).
output "domain" {
  value = var.domain
}

output "cloudfront_domain" {
  value = aws_cloudfront_distribution.site.domain_name
}

output "certificate_validation" {
  value = [for option in aws_acm_certificate.site.domain_validation_options : {
    name  = option.resource_record_name
    type  = option.resource_record_type
    value = option.resource_record_value
  }]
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
