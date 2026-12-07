# infra/

Konfigurasi deployment dan infrastruktur. Panduan lengkap: [docs/architecture/deployment.md](../docs/architecture/deployment.md).

| Folder | Isi |
|---|---|
| `terraform/` | Terraform IaC untuk GCP serverless (APIs, Artifact Registry, Cloud SQL, IAM/WIF, Secret Manager containers, Cloud Run v2, Scheduler, Billing Budget) |
| `cloud-run/` | Manifest atau skrip deploy tambahan (mis. `service.yaml`, Cloud Run Job) |
| `tailscale/` | Konfigurasi sidecar Tailscale untuk menjangkau 9router (opsional; jalur cloud default pakai Vertex AI) |

Aturan: tidak ada rahasia di folder ini. Nilai rahasia berasal dari Secret Manager.

## Quickstart Terraform (`infra/terraform/`)

1. **Bootstrap bucket state GCS (sekali per project):**
   ```bash
   gcloud storage buckets create gs://learnfl0w-tfstate --location=asia-southeast2 --uniform-bucket-level-access
   gcloud storage buckets update gs://learnfl0w-tfstate --versioning
   ```
2. **Siapkan config lokal (jangan di-commit):**
   ```bash
   cd infra/terraform
   cp backend.hcl.example backend.hcl
   cp terraform.tfvars.example terraform.tfvars
   ```
3. **Fase 1 (base infra: APIs, registry, Cloud SQL, IAM/WIF, container Secret Manager):**
   ```bash
   terraform init -backend-config=backend.hcl
   terraform apply -var-file=terraform.tfvars
   ```
4. **Isi nilai secret & push image pertama:**
   - Ambil password DB dari `terraform output -raw db_password`, lalu isi seluruh secret lewat `gcloud secrets versions add <nama-secret> --data-file=-`.
   - Aktifkan ekstensi `vector` pada database `learnfl0w`: `CREATE EXTENSION IF NOT EXISTS vector;`.
   - Build & push image awal (`backend`, `frontend`, `langflow`) ke Artifact Registry (atau jalankan `deploy.yml`).
5. **Fase 2 (deploy Cloud Run services, Cloud Run Job, dan Scheduler):**
   - Set `enable_cloud_run = true` di `terraform.tfvars` lalu jalankan `terraform apply -var-file=terraform.tfvars`.
   - Ambil `FRONTEND_URL`, isi `cors_origins` di `terraform.tfvars`, dan `terraform apply` sekali lagi.
6. **Pasca demo UAS (hentikan billing):**
   ```bash
   terraform destroy -var-file=terraform.tfvars
   ```
