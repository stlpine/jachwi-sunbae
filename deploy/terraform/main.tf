data "google_project" "this" {}

locals {
  apis = [
    "compute.googleapis.com",
    "iam.googleapis.com",
    "iap.googleapis.com",
    "monitoring.googleapis.com",
    "billingbudgets.googleapis.com",
    "pubsub.googleapis.com",
    "cloudfunctions.googleapis.com",
    "run.googleapis.com",
    "cloudbuild.googleapis.com",
    "artifactregistry.googleapis.com",
    "eventarc.googleapis.com",
    "storage.googleapis.com",
    "logging.googleapis.com",
  ]
  family = split("-", var.machine_type)[0]
  arm    = contains(["c4a", "t2a"], local.family)
  # Hyperdisk on C3 too, so moving to C4 later is a machine type change, not a new disk.
  disk_type = contains(["c3", "c4", "c4a", "c4d", "n4"], local.family) ? "hyperdisk-balanced" : "pd-balanced"
}

resource "google_project_service" "apis" {
  for_each           = toset(local.apis)
  service            = each.value
  disable_on_destroy = false
}

# Our own network: the default one opens SSH and RDP to the internet.
resource "google_compute_network" "main" {
  name                    = "jachwi"
  auto_create_subnetworks = false
  depends_on              = [google_project_service.apis]
}

resource "google_compute_subnetwork" "main" {
  name          = "jachwi-${var.region}"
  network       = google_compute_network.main.id
  ip_cidr_range = "10.10.0.0/24"
}

resource "google_compute_firewall" "web" {
  name          = "jachwi-allow-web"
  network       = google_compute_network.main.id
  source_ranges = ["0.0.0.0/0"]
  target_tags   = ["jachwi-server"]
  allow {
    protocol = "tcp"
    ports    = ["80", "443"]
  }
}

# SSH only through Identity-Aware Proxy: gcloud compute ssh --tunnel-through-iap.
resource "google_compute_firewall" "iap_ssh" {
  name          = "jachwi-allow-iap-ssh"
  network       = google_compute_network.main.id
  source_ranges = ["35.235.240.0/20"]
  target_tags   = ["jachwi-server"]
  allow {
    protocol = "tcp"
    ports    = ["22"]
  }
}

# Static, so the DuckDNS record survives restarts and resizes.
resource "google_compute_address" "server" {
  name       = "jachwi-server"
  depends_on = [google_project_service.apis]
}

resource "google_compute_resource_policy" "daily_snapshot" {
  name = "jachwi-daily-snapshot"
  snapshot_schedule_policy {
    schedule {
      daily_schedule {
        days_in_cycle = 1
        start_time    = "18:00" # UTC, 03:00 in Korea
      }
    }
    retention_policy {
      max_retention_days    = var.snapshot_days
      on_source_disk_delete = "APPLY_RETENTION_POLICY"
    }
  }
  depends_on = [google_project_service.apis]
}

resource "google_compute_instance" "server" {
  name                      = "jachwi-server"
  machine_type              = var.machine_type
  tags                      = ["jachwi-server"]
  allow_stopping_for_update = true

  boot_disk {
    initialize_params {
      image             = local.arm ? "ubuntu-os-cloud/ubuntu-2404-lts-arm64" : "ubuntu-os-cloud/ubuntu-2404-lts-amd64"
      size              = var.disk_size_gb
      type              = local.disk_type
      resource_policies = [google_compute_resource_policy.daily_snapshot.id]
      # Hyperdisk's free baseline; anything above it is billed per month.
      provisioned_iops       = local.disk_type == "hyperdisk-balanced" ? 3000 : null
      provisioned_throughput = local.disk_type == "hyperdisk-balanced" ? 140 : null
    }
  }

  network_interface {
    subnetwork = google_compute_subnetwork.main.id
    access_config {
      nat_ip = google_compute_address.server.address
    }
  }

  shielded_instance_config {
    enable_secure_boot          = true
    enable_vtpm                 = true
    enable_integrity_monitoring = true
  }

  metadata = {
    enable-oslogin = "TRUE"
    startup-script = file("${path.module}/startup.sh")
  }

  # No service account: any container could ask the metadata server for its token.
}
