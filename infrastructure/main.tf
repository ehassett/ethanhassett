locals {
  domain = "ethanhassett.com"
  cloudflare_account_member_idps = [
    for idp in data.cloudflare_zero_trust_access_identity_providers.this.result : idp.id
    if idp.type == "cloudflare" && idp.name == "Cloudflare account members"
  ]
}

data "cloudflare_zone" "this" {
  filter = {
    name = local.domain
  }
}

data "cloudflare_zero_trust_access_identity_providers" "this" {
  account_id = var.account_id
}

resource "cloudflare_worker" "this" {
  account_id = var.account_id
  name       = "ethanhassett"

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_workers_custom_domain" "this" {
  account_id       = var.account_id
  hostname         = local.domain
  previews_enabled = true
  service          = cloudflare_worker.this.name
  zone_id          = data.cloudflare_zone.this.zone_id

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_turnstile_widget" "production" {
  account_id = var.account_id
  name       = "ethanhassett-production"
  domains    = [local.domain]
  mode       = "invisible"
  region     = "world"

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_turnstile_widget" "preview" {
  account_id = var.account_id
  name       = "ethanhassett-staging"
  domains    = ["staging.${local.domain}"]
  mode       = "invisible"
  region     = "world"

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_zero_trust_access_policy" "preview" {
  account_id = var.account_id
  name       = "Cloudflare Workers Preview URLs"
  decision   = "allow"

  include = [{
    cloudflare_account_member = {
      account_id = var.account_id
    }
  }]

  exclude = []
  require = []

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_zero_trust_access_application" "preview" {
  account_id                 = var.account_id
  name                       = "ethanhassett - Cloudflare Workers"
  type                       = "self_hosted"
  allowed_idps               = local.cloudflare_account_member_idps
  session_duration           = "24h"
  app_launcher_visible       = true
  http_only_cookie_attribute = true

  destinations = [{
    type      = "preview_worker"
    worker_id = cloudflare_worker.this.id
  }]

  policies = [{
    id         = cloudflare_zero_trust_access_policy.preview.id
    precedence = 1
  }]

  lifecycle {
    prevent_destroy = true

    precondition {
      condition     = length(local.cloudflare_account_member_idps) > 0
      error_message = "At least one Cloudflare account members identity provider must exist."
    }
  }
}

resource "cloudflare_ruleset" "www_redirect" {
  zone_id = data.cloudflare_zone.this.zone_id
  name    = "default"
  kind    = "zone"
  phase   = "http_request_dynamic_redirect"

  rules = [{
    ref         = "redirect-www-to-apex"
    description = "Redirect from www to apex"
    expression  = "(http.request.full_uri wildcard r\"https://www.*\")"
    action      = "redirect"
    enabled     = true

    action_parameters = {
      from_value = {
        preserve_query_string = true
        status_code           = 301
        target_url = {
          expression = "wildcard_replace(http.request.full_uri, r\"https://www.*\", r\"https://$${1}\")"
        }
      }
    }
  }]

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_dns_record" "this" {
  for_each = var.dns_records

  zone_id  = data.cloudflare_zone.this.zone_id
  name     = each.value.name
  type     = each.value.type
  content  = each.value.content
  ttl      = each.value.ttl
  proxied  = each.value.proxied
  priority = each.value.priority

  lifecycle {
    prevent_destroy = true
  }
}
