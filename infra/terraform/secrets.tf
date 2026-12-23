# Secret containers only. Never store plaintext secret values in Terraform state or Git.
# Populate versions manually via `gcloud secrets versions add <name> --data-file=-`.
locals {
  secret_names = toset([
    "database-url",
    "jwt-secret",
    "admin-emails",
    "langflow-api-key",
    "internal-tool-token",
    "langflow-database-url",
    "langflow-secret-key",
    "langflow-superuser",
    "langflow-superuser-password",
    "google-api-key",
  ])
}

resource "google_secret_manager_secret" "app" {
  for_each = local.secret_names

  secret_id = each.value

  replication {
    auto {}
  }

  depends_on = [google_project_service.enabled]
}
