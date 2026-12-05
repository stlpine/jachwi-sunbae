variable "project_id" {
  description = "GCP project that holds the server."
  type        = string
}

variable "billing_account" {
  description = "Billing account ID (XXXXXX-XXXXXX-XXXXXX), for the budget."
  type        = string
}

variable "alert_email" {
  description = "Where uptime and budget alerts go."
  type        = string
}

variable "api_domain" {
  description = "The API's domain (the DuckDNS name), checked by the uptime check."
  type        = string
}

variable "region" {
  type    = string
  default = "asia-northeast3"
}

variable "zone" {
  type    = string
  default = "asia-northeast3-a"
}

variable "machine_type" {
  description = "Change and apply to resize (the VM restarts). Fallback if C4 has no quota: c3-highcpu-8 (C3 comes in 4, 8, 22, 44 vCPUs)."
  type        = string
  default     = "c4-highcpu-8"
}

variable "disk_size_gb" {
  description = "Size doesn't change speed: Hyperdisk Balanced includes 3,000 IOPS and 140 MB/s at any size."
  type        = number
  default     = 100
}

variable "snapshot_days" {
  description = "How long daily disk snapshots are kept."
  type        = number
  default     = 7
}

variable "budget_amount" {
  description = "Spend on this project, before credits, at which the VM is stopped."
  type        = number
  default     = 380000
}

variable "budget_currency" {
  description = "Must match the billing account's currency."
  type        = string
  default     = "KRW"
}
