variable "account_id" {
  description = "Cloudflare account ID."
  type        = string
}

variable "dns_records" {
  description = "DNS records for the site."
  type = map(object({
    name     = string
    type     = string
    content  = string
    ttl      = optional(number, 3600)
    proxied  = optional(bool, false)
    priority = optional(number)
  }))

  validation {
    condition = alltrue([
      for record in values(var.dns_records) : try(
        length(trimspace(record.name)) > 0 &&
        length(trimspace(record.content)) > 0,
        false
      )
    ])
    error_message = "DNS record names and content must not be empty."
  }

  validation {
    condition = alltrue([
      for record in values(var.dns_records) : try(
        contains(["A", "AAAA", "CNAME", "MX", "NS", "OPENPGPKEY", "PTR", "TXT"], record.type),
        false
      )
    ])
    error_message = "DNS record types must be A, AAAA, CNAME, MX, NS, OPENPGPKEY, PTR, or TXT."
  }

  validation {
    condition = alltrue([
      for record in values(var.dns_records) : try(record.ttl > 0, false)
    ])
    error_message = "DNS record TTLs must be set."
  }

  validation {
    condition = alltrue([
      for record in values(var.dns_records) : try(
        record.type == "MX" ? (
          record.priority != null &&
          record.priority >= 0 &&
          record.priority <= 65535
        ) : true,
        false
      )
    ])
    error_message = "MX records must have a priority between 0 and 65535."
  }
}
