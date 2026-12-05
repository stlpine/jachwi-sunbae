output "server_ip" {
  description = "Point the DuckDNS name here."
  value       = google_compute_address.server.address
}

output "ssh" {
  value = "gcloud compute ssh ${google_compute_instance.server.name} --zone ${var.zone} --project ${var.project_id} --tunnel-through-iap"
}
