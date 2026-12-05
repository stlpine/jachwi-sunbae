#!/bin/sh
# Updates the server to the latest main: code, images, then a health check. Prints
# nothing and exits when nothing changed, so the timer (deploy/install-timer.sh) can
# run it every few minutes. By hand: ~/jachwi-sunbae/deploy/update.sh
set -eu

# Wrapped in a function so the whole file is read before git pull can rewrite it.
main() {
  cd "$(dirname "$0")/.."
  if [ "$(id -u)" -eq 0 ]; then
    docker="docker"
    # Keep the checkout owned by its user; root's pulls would leave root-owned files.
    owner=$(stat -c %U .)
    git="runuser -u $owner -- env HOME=$(getent passwd "$owner" | cut -d: -f6) git"
  else
    docker="sudo docker"
    git="git"
  fi
  compose="$docker compose -f deploy/compose.yaml"

  before=$(state)
  $git pull -q --ff-only
  # Our images only: Docker Hub limits anonymous pulls to about 10 an hour per IP, so
  # Caddy is updated by hand: $compose pull caddy && $compose up -d
  $compose pull -q api ocr
  running=$($compose ps -q --status running | wc -l)
  services=$($compose config --services | wc -l)
  if [ "$(state)" = "$before" ] && [ "$running" -eq "$services" ]; then
    exit 0
  fi

  echo "$(date -Is) updating"
  $compose up -d --remove-orphans
  # Old image layers pile up with every deploy.
  $docker image prune -f >/dev/null
  $compose ps
  check_health
}

# The checked-out commit and the local ID of every image the stack uses.
state() {
  $git rev-parse HEAD
  for image in $($compose config --images); do
    $docker image inspect --format '{{.Id}}' "$image" 2>/dev/null || echo "missing $image"
  done
}

check_health() {
  domain=$(sed -n 's/^API_DOMAIN=//p' deploy/.env)
  i=0
  while [ "$i" -lt 30 ]; do
    if curl -fsS "https://$domain/health" >/dev/null 2>&1; then
      echo "healthy: https://$domain/health"
      $compose logs --since 3m api | grep -o 'LLM ready[^"]*' | tail -1 || true
      return 0
    fi
    i=$((i + 1))
    sleep 2
  done
  echo "not healthy after 60 s; see: $compose logs --tail 50 api" >&2
  return 1
}

main "$@"
