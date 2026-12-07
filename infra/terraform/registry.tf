resource "google_artifact_registry_repository" "app" {
  location      = var.region
  repository_id = var.ar_repository
  format        = "DOCKER"
  description   = "Docker images for learnfl0w (backend, frontend, langflow)"

  cleanup_policies {
    id     = "delete-untagged"
    action = "DELETE"
    condition {
      tag_state  = "UNTAGGED"
      older_than = "604800s"
    }
  }

  cleanup_policies {
    id     = "keep-recent"
    action = "KEEP"
    most_recent_versions {
      keep_count = 5
    }
  }

  depends_on = [google_project_service.enabled]
}
