locals {
  registry_base  = "${var.region}-docker.pkg.dev/${var.project_id}/${var.ar_repository}"
  backend_image  = var.backend_image != "" ? var.backend_image : "${local.registry_base}/backend:latest"
  frontend_image = var.frontend_image != "" ? var.frontend_image : "${local.registry_base}/frontend:latest"
  langflow_image = var.langflow_image != "" ? var.langflow_image : "${local.registry_base}/langflow:latest"
}

resource "google_cloud_run_v2_service" "langflow" {
  count = var.enable_cloud_run ? 1 : 0

  name     = "learnfl0w-langflow"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    service_account                  = google_service_account.sa["sa-langflow"].email
    timeout                          = "300s"
    max_instance_request_concurrency = 10

    scaling {
      min_instance_count = var.min_instances
      max_instance_count = 2
    }

    volumes {
      name = "cloudsql"
      cloud_sql_instance {
        instances = [google_sql_database_instance.main.connection_name]
      }
    }

    containers {
      image = local.langflow_image

      ports {
        container_port = 7860
      }

      resources {
        limits = {
          cpu    = "2"
          memory = "2Gi"
        }
        cpu_idle = false
      }

      volume_mounts {
        name       = "cloudsql"
        mount_path = "/cloudsql"
      }

      env {
        name  = "LANGFLOW_AUTO_LOGIN"
        value = "false"
      }
      env {
        name  = "LANGFLOW_PORT"
        value = "7860"
      }
      env {
        name  = "LANGFLOW_VARIABLES_TO_GET_FROM_ENVIRONMENT"
        value = "GOOGLE_API_KEY,INTERNAL_TOOL_TOKEN,VERTEX_PROJECT,VERTEX_LOCATION"
      }
      env {
        name = "GOOGLE_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app["google-api-key"].secret_id
            version = "latest"
          }
        }
      }
      env {
        name  = "VERTEX_PROJECT"
        value = var.project_id
      }
      env {
        name  = "VERTEX_LOCATION"
        value = var.region
      }
      env {
        name = "LANGFLOW_DATABASE_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app["langflow-database-url"].secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "LANGFLOW_SECRET_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app["langflow-secret-key"].secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "LANGFLOW_SUPERUSER"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app["langflow-superuser"].secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "LANGFLOW_SUPERUSER_PASSWORD"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app["langflow-superuser-password"].secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "INTERNAL_TOOL_TOKEN"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app["internal-tool-token"].secret_id
            version = "latest"
          }
        }
      }

      startup_probe {
        http_get {
          path = "/health_check"
          port = 7860
        }
        period_seconds    = 10
        failure_threshold = 30
      }
    }
  }

  lifecycle {
    ignore_changes = [template[0].containers[0].image]
  }

  depends_on = [
    google_sql_database.langflow,
    google_secret_manager_secret.app,
  ]
}

# Private service: grant invoker ONLY to sa-backend.
resource "google_cloud_run_v2_service_iam_member" "langflow_invoker" {
  count = var.enable_cloud_run ? 1 : 0

  name     = google_cloud_run_v2_service.langflow[0].name
  location = var.region
  role     = "roles/run.invoker"
  member   = "serviceAccount:${google_service_account.sa["sa-backend"].email}"
}

resource "google_cloud_run_v2_service" "backend" {
  count = var.enable_cloud_run ? 1 : 0

  name     = "learnfl0w-backend"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    service_account                  = google_service_account.sa["sa-backend"].email
    timeout                          = "300s"
    max_instance_request_concurrency = 20

    scaling {
      min_instance_count = var.min_instances
      max_instance_count = 3
    }

    volumes {
      name = "cloudsql"
      cloud_sql_instance {
        instances = [google_sql_database_instance.main.connection_name]
      }
    }

    containers {
      image = local.backend_image

      ports {
        container_port = 8080
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "1Gi"
        }
        cpu_idle = false
      }

      volume_mounts {
        name       = "cloudsql"
        mount_path = "/cloudsql"
      }

      env {
        name  = "APP_ENV"
        value = "cloud"
      }
      env {
        name  = "CORS_ORIGINS"
        value = var.cors_origins
      }
      env {
        name  = "LANGFLOW_BASE_URL"
        value = google_cloud_run_v2_service.langflow[0].uri
      }
      env {
        name  = "LANGFLOW_USE_ID_TOKEN"
        value = "true"
      }
      env {
        name  = "LLM_PROVIDER"
        value = var.llm_provider
      }
      env {
        name  = "LLM_FALLBACK_PROVIDER"
        value = "vertex"
      }
      env {
        name  = "VERTEX_PROJECT"
        value = var.project_id
      }
      env {
        name  = "VERTEX_LOCATION"
        value = var.region
      }
      env {
        name  = "EMBEDDING_PROVIDER"
        value = "vertex"
      }
      env {
        name = "DATABASE_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app["database-url"].secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "JWT_SECRET"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app["jwt-secret"].secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "ADMIN_EMAILS"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app["admin-emails"].secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "LANGFLOW_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app["langflow-api-key"].secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "INTERNAL_TOOL_TOKEN"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app["internal-tool-token"].secret_id
            version = "latest"
          }
        }
      }

      startup_probe {
        http_get {
          path = "/health"
          port = 8080
        }
        period_seconds    = 10
        failure_threshold = 12
      }
    }
  }

  lifecycle {
    ignore_changes = [template[0].containers[0].image]
  }

  depends_on = [
    google_sql_database.app,
    google_secret_manager_secret.app,
  ]
}

resource "google_cloud_run_v2_service_iam_member" "backend_public" {
  count = var.enable_cloud_run ? 1 : 0

  name     = google_cloud_run_v2_service.backend[0].name
  location = var.region
  role     = "roles/run.invoker"
  member   = "allUsers"
}

resource "google_cloud_run_v2_service" "frontend" {
  count = var.enable_cloud_run ? 1 : 0

  name     = "learnfl0w-frontend"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    service_account                  = google_service_account.sa["sa-frontend"].email
    timeout                          = "60s"
    max_instance_request_concurrency = 80

    scaling {
      min_instance_count = var.min_instances
      max_instance_count = 3
    }

    containers {
      image = local.frontend_image

      ports {
        container_port = 8080
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
        cpu_idle = true
      }

      startup_probe {
        http_get {
          path = "/api/health"
          port = 8080
        }
        period_seconds    = 10
        failure_threshold = 12
      }
    }
  }

  lifecycle {
    ignore_changes = [template[0].containers[0].image]
  }

  depends_on = [google_project_service.enabled]
}

resource "google_cloud_run_v2_service_iam_member" "frontend_public" {
  count = var.enable_cloud_run ? 1 : 0

  name     = google_cloud_run_v2_service.frontend[0].name
  location = var.region
  role     = "roles/run.invoker"
  member   = "allUsers"
}

resource "google_cloud_run_v2_job" "jobs" {
  count = var.enable_cloud_run ? 1 : 0

  name     = "learnfl0w-jobs"
  location = var.region

  template {
    template {
      service_account = google_service_account.sa["sa-jobs"].email

      volumes {
        name = "cloudsql"
        cloud_sql_instance {
          instances = [google_sql_database_instance.main.connection_name]
        }
      }

      containers {
        image   = local.backend_image
        command = ["python"]
        args    = ["scripts/check_links.py"]

        volume_mounts {
          name       = "cloudsql"
          mount_path = "/cloudsql"
        }

        env {
          name = "DATABASE_URL"
          value_source {
            secret_key_ref {
              secret  = google_secret_manager_secret.app["database-url"].secret_id
              version = "latest"
            }
          }
        }
      }
    }
  }

  lifecycle {
    ignore_changes = [template[0].template[0].containers[0].image]
  }

  depends_on = [
    google_sql_database.app,
    google_secret_manager_secret.app,
  ]
}

resource "google_cloud_run_v2_job_iam_member" "jobs_invoker" {
  count = var.enable_cloud_run ? 1 : 0

  name     = google_cloud_run_v2_job.jobs[0].name
  location = var.region
  role     = "roles/run.invoker"
  member   = "serviceAccount:${google_service_account.sa["sa-jobs"].email}"
}

resource "google_cloud_scheduler_job" "link_check_weekly" {
  count = var.enable_cloud_run ? 1 : 0

  name      = "link-check-weekly"
  region    = var.region
  schedule  = "0 3 * * 1"
  time_zone = "Asia/Jakarta"

  http_target {
    http_method = "POST"
    uri         = "https://run.googleapis.com/v2/${google_cloud_run_v2_job.jobs[0].id}:run"

    oauth_token {
      service_account_email = google_service_account.sa["sa-jobs"].email
    }
  }

  depends_on = [google_project_service.enabled]
}

resource "google_billing_budget" "uas_guard" {
  count = var.billing_account_id != "" ? 1 : 0

  billing_account = var.billing_account_id
  display_name    = "learnfl0w-uas-budget"

  budget_filter {
    projects = ["projects/${data.google_project.current.number}"]
  }

  amount {
    specified_amount {
      currency_code = "USD"
      units         = tostring(var.budget_amount_usd)
    }
  }

  threshold_rules {
    threshold_percent = 0.5
  }
  threshold_rules {
    threshold_percent = 0.8
  }
  threshold_rules {
    threshold_percent = 1.0
  }

  depends_on = [google_project_service.enabled]
}
