# Login with e-mail and password. Accounts are created only by the administrator.
resource "aws_cognito_user_pool" "users" {
  name                     = var.name
  username_attributes      = ["email"]
  auto_verified_attributes = ["email"]
  user_pool_tier           = "ESSENTIALS"
  mfa_configuration        = "OFF"

  admin_create_user_config {
    allow_admin_create_user_only = true
  }

  password_policy {
    minimum_length                   = 12
    require_lowercase                = true
    require_numbers                  = true
    require_symbols                  = true
    require_uppercase                = true
    temporary_password_validity_days = 7
  }

  lifecycle {
    prevent_destroy = true
  }
}

# Public client for the app's own login page: no secret, password login and session refresh only.
resource "aws_cognito_user_pool_client" "web" {
  name                          = "${var.name}-web"
  user_pool_id                  = aws_cognito_user_pool.users.id
  generate_secret               = false
  explicit_auth_flows           = ["ALLOW_USER_PASSWORD_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"]
  prevent_user_existence_errors = "ENABLED"
  enable_token_revocation       = true
  access_token_validity         = 30
  id_token_validity             = 30
  refresh_token_validity        = 1

  token_validity_units {
    access_token  = "minutes"
    id_token      = "minutes"
    refresh_token = "days"
  }
}

# Exchanges the login token for temporary AWS credentials. No anonymous access.
resource "aws_cognito_identity_pool" "identities" {
  identity_pool_name               = replace(var.name, "-", "_")
  allow_unauthenticated_identities = false

  cognito_identity_providers {
    client_id               = aws_cognito_user_pool_client.web.id
    provider_name           = aws_cognito_user_pool.users.endpoint
    server_side_token_check = true
  }

  lifecycle {
    prevent_destroy = true
  }
}

# Passes the user pool `sub` as the session tag `owner`: the same key the record uses in any storage.
resource "aws_cognito_identity_pool_provider_principal_tag" "owner" {
  identity_pool_id       = aws_cognito_identity_pool.identities.id
  identity_provider_name = aws_cognito_user_pool.users.endpoint
  use_defaults           = false
  principal_tags = {
    owner = "sub"
  }
}

data "aws_iam_policy_document" "budget_trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity", "sts:TagSession"]
    principals {
      type        = "Federated"
      identifiers = ["cognito-identity.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "cognito-identity.amazonaws.com:aud"
      values   = [aws_cognito_identity_pool.identities.id]
    }
    condition {
      test     = "ForAnyValue:StringEquals"
      variable = "cognito-identity.amazonaws.com:amr"
      values   = ["authenticated"]
    }
  }
}

# Each session reaches only its own record. `$${...}` is an IAM policy variable, not Terraform.
data "aws_iam_policy_document" "own_budget" {
  statement {
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.data.arn]
    condition {
      test     = "StringEquals"
      variable = "s3:prefix"
      values   = ["budgets/$${aws:PrincipalTag/owner}.json"]
    }
  }

  statement {
    actions   = ["s3:GetObject", "s3:PutObject"]
    resources = ["${aws_s3_bucket.data.arn}/budgets/$${aws:PrincipalTag/owner}.json"]
  }
}

resource "aws_iam_role" "budget" {
  name_prefix        = "${var.name}-budget-"
  assume_role_policy = data.aws_iam_policy_document.budget_trust.json
}

resource "aws_iam_role_policy" "own_budget" {
  name   = "own-budget"
  role   = aws_iam_role.budget.id
  policy = data.aws_iam_policy_document.own_budget.json
}

resource "aws_cognito_identity_pool_roles_attachment" "identities" {
  identity_pool_id = aws_cognito_identity_pool.identities.id
  roles = {
    authenticated = aws_iam_role.budget.arn
  }
}
