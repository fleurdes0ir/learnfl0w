resource "random_password" "db_password" {
  length  = 24
  special = false
}

resource "google_sql_database_instance" "main" {
  name                = "learnfl0w-db"
  database_version    = "POSTGRES_16"
  region              = var.region
  deletion_protection = var.db_deletion_protection

  settings {
    edition           = "ENTERPRISE"
    tier              = var.db_tier
    availability_type = "ZONAL"
    disk_type         = "PD_SSD"
    disk_size         = 10
    disk_autoresize   = true

    backup_configuration {
      enabled = true
    }
  }

  depends_on = [google_project_service.enabled]
}

resource "google_sql_database" "app" {
  name     = "learnfl0w"
  instance = google_sql_database_instance.main.name
}

resource "google_sql_database" "langflow" {
  name     = "langflow"
  instance = google_sql_database_instance.main.name
}

resource "google_sql_user" "app" {
  name     = "learnfl0w"
  instance = google_sql_database_instance.main.name
  password = random_password.db_password.result
}
