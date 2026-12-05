#!/bin/sh
# Installs a systemd timer that runs deploy/update.sh every 5 minutes, so a push to
# main reaches the server once CI has published its images. Run once on the VM:
#   sudo ~/jachwi-sunbae/deploy/install-timer.sh
# Logs: journalctl -u jachwi-update. Stop: sudo systemctl disable --now jachwi-update.timer
set -eu
script="$(cd "$(dirname "$0")" && pwd)/update.sh"

cat >/etc/systemd/system/jachwi-update.service <<UNIT
[Unit]
Description=Update jachwi-sunbae to the latest main
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=$script
UNIT

cat >/etc/systemd/system/jachwi-update.timer <<UNIT
[Unit]
Description=Check for jachwi-sunbae updates every 5 minutes

[Timer]
# On the clock (:00, :05, ...), so it fires however long ago the VM booted.
OnCalendar=*:0/5
Persistent=true

[Install]
WantedBy=timers.target
UNIT

systemctl daemon-reload
systemctl enable --now jachwi-update.timer
systemctl list-timers jachwi-update.timer --no-pager
