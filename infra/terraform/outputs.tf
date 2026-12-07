output "GCP_PROJECT_ID" {
  value = var.project_id
}

output "GCP_REGION" {
  value = var.region
}

output "AR_REPOSITORY" {
  value = google_artifact_registry_repository.app.repository_id
}

output "CLOUDSQL_INSTANCE" {
  value = google_sql_database_instance.main.connection_name
}

output "WIF_PROVIDER" {
  value = google_iam_workload_identity_pool_provider.github.name
}

output "WIF_SERVICE_ACCOUNT" {
  value = google_service_account.sa["sa-deployer"].email
}

output "LANGFLOW_URL" {
  value = var.enable_cloud_run ? google_cloud_run_v2_service.langflow[0].uri : null
}

output "BACKEND_URL" {
  value = var.enable_cloud_run ? google_cloud_run_v2_service.backend[0].uri : null
}

output "FRONTEND_URL" {
  value = var.enable_cloud_run ? google_cloud_run_v2_service.frontend[0].uri : null
}

output "db_password" {
  value     = random_password.db_password.result
  sensitive = true
}
