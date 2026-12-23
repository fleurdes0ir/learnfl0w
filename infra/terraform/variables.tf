variable "project_id" {
  description = "GCP project ID."
  type        = string
}

variable "region" {
  description = "GCP region for Cloud Run, Cloud SQL, and Artifact Registry."
  type        = string
  default     = "asia-southeast2"
}

variable "github_repo" {
  description = "GitHub repository in OWNER/REPO format for Workload Identity Federation."
  type        = string
}

variable "ar_repository" {
  description = "Artifact Registry Docker repository ID."
  type        = string
  default     = "learnfl0w"
}

variable "db_tier" {
  description = "Cloud SQL machine tier. Upgrade to db-g1-small if 2 DBs need more RAM during pilot/demo."
  type        = string
  default     = "db-f1-micro"
}

variable "db_deletion_protection" {
  description = "Set false so terraform destroy works after the UAS demo."
  type        = bool
  default     = false
}

variable "min_instances" {
  description = "Minimum Cloud Run instances. Keep 0 idle; set 1 during demo week."
  type        = number
  default     = 0
}

variable "llm_provider" {
  description = "Primary LLM variant on cloud."
  type        = string
  default     = "aistudio"
}

variable "enable_cloud_run" {
  description = "Phase 1 false (base infra + secrets + registry); Phase 2 true after secrets and first images exist."
  type        = bool
  default     = false
}

variable "backend_image" {
  description = "Optional custom backend image URI; defaults to Artifact Registry latest."
  type        = string
  default     = ""
}

variable "frontend_image" {
  description = "Optional custom frontend image URI; defaults to Artifact Registry latest."
  type        = string
  default     = ""
}

variable "langflow_image" {
  description = "Optional custom langflow image URI; defaults to Artifact Registry latest."
  type        = string
  default     = ""
}

variable "cors_origins" {
  description = "Comma-separated CORS origins for backend (set after frontend URL is known)."
  type        = string
  default     = ""
}

variable "billing_account_id" {
  description = "Optional GCP billing account ID for budget alerts."
  type        = string
  default     = ""
}

variable "budget_amount_usd" {
  description = "Monthly budget threshold in USD for billing alerts."
  type        = number
  default     = 150
}
