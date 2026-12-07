variable "aws_region" {
  description = "AWS region for the dedicated CRM production stack."
  type        = string
  default     = "us-east-2"
}

variable "aws_account_id" {
  description = "Only AWS account in which this stack is permitted to operate."
  type        = string
  default     = "182018075072"

  validation {
    condition     = can(regex("^[0-9]{12}$", var.aws_account_id))
    error_message = "aws_account_id must be a 12-digit AWS account ID."
  }
}

variable "domain_name" {
  description = "Public DNS name for the CRM."
  type        = string
  default     = "crm.corgiinvest.com"
}

variable "hosted_zone_id" {
  description = "Existing public Route 53 zone ID for corgiinvest.com."
  type        = string
  default     = "Z09323993H0DWKCCNCZWY"
}

variable "github_repository" {
  description = "GitHub organization and repository allowed to deploy the CRM."
  type        = string
  default     = "corgi-etf/twenty"
}

variable "github_environment" {
  description = "GitHub environment required in the deploy role OIDC subject."
  type        = string
  default     = "production"
}

variable "github_oidc_provider_arn" {
  description = "ARN of the existing account-level GitHub Actions OIDC provider."
  type        = string
  default     = "arn:aws:iam::182018075072:oidc-provider/token.actions.githubusercontent.com"
}

variable "dialer_github_connection_arn" {
  description = "Existing AWS CodeConnection selected for the private dialer source; repository access must pass the package-only preflight."
  type        = string
  default     = "arn:aws:codeconnections:us-east-2:182018075072:connection/cf7c9ef1-0b3c-4e5e-b463-e492c7ee76d0"

  validation {
    condition     = can(regex("^arn:aws:codeconnections:us-east-2:182018075072:connection/[0-9a-f-]+$", var.dialer_github_connection_arn))
    error_message = "dialer_github_connection_arn must be a CodeConnections ARN in the CRM production account and region."
  }
}

variable "dialer_github_repository" {
  description = "Corgi-controlled release mirror that publishes independently versioned Corgi Dialer packages."
  type        = string
  default     = "Corgi-ETF/corgi-dialer"

  validation {
    condition     = var.dialer_github_repository == "Corgi-ETF/corgi-dialer"
    error_message = "Production dialer releases must come from the Corgi-ETF/corgi-dialer release mirror."
  }
}

variable "dialer_package_upstream_repository" {
  description = "Upstream repository identity embedded in and enforced by the dialer package contract."
  type        = string
  default     = "Corgi-Star/corgi-dialer"

  validation {
    condition     = var.dialer_package_upstream_repository == "Corgi-Star/corgi-dialer"
    error_message = "The dialer package contract must retain Corgi-Star/corgi-dialer as its upstream source identity."
  }
}

variable "dialer_release_branch" {
  description = "Default source branch for the CodeConnections action; automated releases are selected by immutable semver tags."
  type        = string
  default     = "main"
}

variable "dialer_release_auto_trigger_enabled" {
  description = "Automatically start the dialer release pipeline for v* tags. Keep false until the first disabled canary package is verified."
  type        = bool
  default     = false
}

variable "dialer_release_deploy_enabled" {
  description = "Include the production deploy stage after package verification. Keep false until CRM compatibility and the dialer kill switch are live."
  type        = bool
  default     = false
}

variable "crm_twenty_version" {
  description = "Twenty server version against which dialer release compatibility is enforced."
  type        = string
  default     = "2.38.1"

  validation {
    condition     = can(regex("^[0-9]+\\.[0-9]+\\.[0-9]+$", var.crm_twenty_version))
    error_message = "crm_twenty_version must be a stable semantic version."
  }
}

variable "server_desired_count" {
  description = "Desired number of Twenty server tasks; use zero only during phase-one secret bootstrap."
  type        = number
  default     = 1

  validation {
    condition     = var.server_desired_count >= 0
    error_message = "server_desired_count cannot be negative."
  }
}

variable "worker_desired_count" {
  description = "Desired number of Twenty worker tasks; use zero only during phase-one secret bootstrap."
  type        = number
  default     = 1

  validation {
    condition     = var.worker_desired_count >= 0
    error_message = "worker_desired_count cannot be negative."
  }
}

variable "monthly_budget_usd" {
  description = "Informational monthly cost budget in USD; no email subscriber is configured."
  type        = number
  default     = 300
}

variable "use_nat_gateways" {
  description = "Use one NAT gateway per AZ; disable temporarily only when the account EIP quota blocks creation."
  type        = bool
  default     = true
}
