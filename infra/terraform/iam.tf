data "google_project" "current" {}

locals {
  service_accounts = toset([
    "sa-backend",
    "sa-frontend",
    "sa-langflow",
    "sa-jobs",
    "sa-deployer",
  ])

  runtime_service_accounts = toset([
    "sa-backend",
    "sa-frontend",
    "sa-langflow",
    "sa-jobs",
  ])

  project_iam_bindings = [
    { sa = "sa-deployer", role = "roles/run.admin" },
    { sa = "sa-deployer", role = "roles/artifactregistry.writer" },
    { sa = "sa-backend", role = "roles/cloudsql.client" },
    { sa = "sa-backend", role = "roles/secretmanager.secretAccessor" },
    { sa = "sa-backend", role = "roles/aiplatform.user" },
    { sa = "sa-langflow", role = "roles/cloudsql.client" },
    { sa = "sa-langflow", role = "roles/secretmanager.secretAccessor" },
    { sa = "sa-langflow", role = "roles/aiplatform.user" },
    { sa = "sa-jobs", role = "roles/cloudsql.client" },
    { sa = "sa-jobs", role = "roles/secretmanager.secretAccessor" },
    { sa = "sa-jobs", role = "roles/aiplatform.user" },
  ]
}

resource "google_service_account" "sa" {
  for_each = local.service_accounts

  account_id   = each.value
  display_name = each.value

  depends_on = [google_project_service.enabled]
}

resource "google_project_iam_member" "sa_roles" {
  for_each = { for b in local.project_iam_bindings : "${b.sa}-${b.role}" => b }

  project = var.project_id
  role    = each.value.role
  member  = "serviceAccount:${google_service_account.sa[each.value.sa].email}"
}

resource "google_service_account_iam_member" "deployer_impersonate" {
  for_each = local.runtime_service_accounts

  service_account_id = google_service_account.sa[each.value].name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.sa["sa-deployer"].email}"
}

resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "github"
  display_name              = "GitHub Actions"

  depends_on = [google_project_service.enabled]
}

resource "google_iam_workload_identity_pool_provider" "github" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github-provider"
  display_name                       = "GitHub OIDC"

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }

  attribute_mapping = {
    "google.subject"       = "assertion.sub"
    "attribute.repository" = "assertion.repository"
  }

  attribute_condition = "assertion.repository == '${var.github_repo}'"
}

resource "google_service_account_iam_member" "wif_deployer" {
  service_account_id = google_service_account.sa["sa-deployer"].name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository/${var.github_repo}"
}
