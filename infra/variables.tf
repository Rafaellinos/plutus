variable "region" {
  description = "Região comercial da AWS onde o app é criado."
  type        = string
  default     = "us-east-1"
}

variable "domain" {
  description = "Domínio do site. Os registros DNS são criados à mão na Cloudflare (veja o README)."
  type        = string
  default     = "plutus.veloso-lino.dev"
}

variable "name" {
  description = "Prefixo dos nomes dos recursos."
  type        = string
  default     = "plutus"

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,30}$", var.name))
    error_message = "Use de 2 a 31 letras minúsculas, números ou hífens, começando por letra."
  }
}
