#!/bin/bash
# Runs as root on every boot. Installs Docker and gVisor once, then reapplies the
# firewall rule that keeps containers away from the metadata server.
set -euo pipefail

if ! command -v runsc >/dev/null; then
  arch=$(dpkg --print-architecture)
  apt-get update
  apt-get install -y ca-certificates curl gnupg
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  echo "deb [arch=$arch signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu noble stable" \
    >/etc/apt/sources.list.d/docker.list
  curl -fsSL https://gvisor.dev/archive.key | gpg --dearmor --yes -o /etc/apt/keyrings/gvisor.gpg
  echo "deb [arch=$arch signed-by=/etc/apt/keyrings/gvisor.gpg] https://storage.googleapis.com/gvisor/releases release main" \
    >/etc/apt/sources.list.d/gvisor.list
  apt-get update
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin runsc
  runsc install
  systemctl restart docker
fi

# The VM has no service account, but the metadata server still describes the VM.
systemctl is-active --quiet docker || systemctl start docker
iptables -C DOCKER-USER -d 169.254.169.254 -j DROP 2>/dev/null ||
  iptables -I DOCKER-USER -d 169.254.169.254 -j DROP
