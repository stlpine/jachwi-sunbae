# GCP has no hard spending cap. The budget publishes its status to Pub/Sub several
# times a day, and the function deletes the VM, its disk and the static IP once spend
# reaches the budget. Credits are excluded, so the budget measures what the credit is
# paying for. Snapshots then expire within snapshot_days.

resource "google_pubsub_topic" "budget" {
  name       = "jachwi-budget"
  depends_on = [google_project_service.apis]
}

resource "google_pubsub_topic_iam_member" "budget_publisher" {
  topic  = google_pubsub_topic.budget.id
  role   = "roles/pubsub.publisher"
  member = "serviceAccount:billing-budget-alert@system.gserviceaccount.com"
}

resource "google_billing_budget" "server" {
  billing_account = var.billing_account
  display_name    = "jachwi-sunbae server"

  budget_filter {
    projects               = ["projects/${data.google_project.this.number}"]
    credit_types_treatment = "EXCLUDE_ALL_CREDITS"
  }

  amount {
    specified_amount {
      currency_code = var.budget_currency
      units         = tostring(var.budget_amount)
    }
  }

  threshold_rules {
    threshold_percent = 0.5
  }
  threshold_rules {
    threshold_percent = 0.9
  }
  threshold_rules {
    threshold_percent = 1.0
  }

  all_updates_rule {
    pubsub_topic                     = google_pubsub_topic.budget.id
    monitoring_notification_channels = [google_monitoring_notification_channel.email.id]
  }

  depends_on = [google_project_service.apis]
}

# Builds the function. A dedicated account, since new projects' default build
# account lacks these roles.
resource "google_service_account" "builder" {
  account_id   = "jachwi-function-builder"
  display_name = "Builds the budget stopper function"
  depends_on   = [google_project_service.apis]
}

resource "google_project_iam_member" "builder" {
  for_each = toset([
    "roles/logging.logWriter",
    "roles/artifactregistry.writer",
    "roles/storage.objectViewer",
  ])
  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.builder.email}"
}

# Runs the function: may delete the server and its IP and be invoked by the Pub/Sub
# trigger, nothing else.
resource "google_service_account" "stopper" {
  account_id   = "jachwi-budget-stopper"
  display_name = "Deletes the server when the budget is spent"
  depends_on   = [google_project_service.apis]
}

resource "google_project_iam_custom_role" "server_remover" {
  role_id = "jachwiServerRemover"
  title   = "Delete the jachwi server"
  permissions = [
    "compute.instances.get",
    "compute.instances.delete",
    "compute.disks.delete",
    "compute.addresses.get",
    "compute.addresses.delete",
    "compute.zoneOperations.get",
    "compute.regionOperations.get",
  ]
  depends_on = [google_project_service.apis]
}

resource "google_project_iam_member" "stopper" {
  for_each = {
    remover = google_project_iam_custom_role.server_remover.id
    invoker = "roles/run.invoker"
  }
  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.stopper.email}"
}

resource "google_storage_bucket" "functions" {
  name                        = "${var.project_id}-functions"
  location                    = var.region
  uniform_bucket_level_access = true
  force_destroy               = true
  depends_on                  = [google_project_service.apis]
}

data "archive_file" "stopper" {
  type        = "zip"
  source_dir  = "${path.module}/stopper"
  output_path = "${path.module}/.build/stopper.zip"
}

resource "google_storage_bucket_object" "stopper" {
  name   = "stopper-${data.archive_file.stopper.output_md5}.zip"
  bucket = google_storage_bucket.functions.name
  source = data.archive_file.stopper.output_path
}

resource "google_cloudfunctions2_function" "stopper" {
  name     = "jachwi-budget-stopper"
  location = var.region

  build_config {
    runtime         = "nodejs22"
    entry_point     = "stopOnBudget"
    service_account = google_service_account.builder.id
    source {
      storage_source {
        bucket = google_storage_bucket.functions.name
        object = google_storage_bucket_object.stopper.name
      }
    }
  }

  service_config {
    max_instance_count    = 1
    available_memory      = "256M"
    timeout_seconds       = 540 # deleting a VM takes a minute or two
    ingress_settings      = "ALLOW_INTERNAL_ONLY"
    service_account_email = google_service_account.stopper.email
    environment_variables = {
      PROJECT  = var.project_id
      REGION   = var.region
      ZONE     = var.zone
      INSTANCE = google_compute_instance.server.name
      ADDRESS  = google_compute_address.server.name
    }
  }

  event_trigger {
    trigger_region        = var.region
    event_type            = "google.cloud.pubsub.topic.v1.messagePublished"
    pubsub_topic          = google_pubsub_topic.budget.id
    retry_policy          = "RETRY_POLICY_RETRY"
    service_account_email = google_service_account.stopper.email
  }

  depends_on = [google_project_iam_member.builder]
}
