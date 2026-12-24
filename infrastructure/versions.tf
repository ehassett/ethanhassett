terraform {
  required_version = "~> 1.13"

  backend "local" {
    path = ".terraform/state/terraform.tfstate"
  }

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.0"
    }
  }
}
