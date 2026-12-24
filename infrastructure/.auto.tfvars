dns_records = {
  www = {
    name    = "www.ethanhassett.com"
    type    = "CNAME"
    content = "ethanhassett.com"
    ttl     = 1
    proxied = true
  }
  mailgun_email = {
    name    = "email.ethanhassett.com"
    type    = "CNAME"
    content = "mailgun.org"
  }
  mailgun_mxa = {
    name     = "ethanhassett.com"
    type     = "MX"
    content  = "mxa.mailgun.org"
    priority = 10
  }
  mailgun_mxb = {
    name     = "ethanhassett.com"
    type     = "MX"
    content  = "mxb.mailgun.org"
    priority = 10
  }
  mailgun_spf = {
    name    = "ethanhassett.com"
    type    = "TXT"
    content = "\"v=spf1 include:mailgun.org ~all\""
  }
  mailgun_dkim = {
    name    = "mx._domainkey.ethanhassett.com"
    type    = "TXT"
    content = "\"k=rsa; p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCa04/EQbsbCP2ankSOzlLc2Me7ecWOfk4VZEeQYDvoMZFfD1maNrBpMj6+aC+2WTUmbzAAx9nNLhw/pWNCpvs02Eyf52oh5Om7HOgREuBzdW3AYe6Q80KYyDudWDB0HbRpI0A2oEZI+k9m60Ki3zM9jpilV9mo/z5zpWNEO538NwIDAQAB\""
  }
  google_verification = {
    name    = "ethanhassett.com"
    type    = "TXT"
    content = "\"google-site-verification=uGTZQ9lPYXpkAKEq24rkDpn1lqWwEwi52lUnLsme9Ew\""
  }
}