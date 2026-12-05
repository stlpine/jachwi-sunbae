#!/bin/sh
# Updates the server to the latest main: code, images, then a health check.
# Run on the VM: ~/jachwi-sunbae/deploy/update.sh (push first and wait for CI's images job).
set -eu
cd "$(dirname "$0")/.."
compose="sudo docker compose -f deploy/compose.yaml"

git pull --ff-only
$compose pull
$compose up -d --remove-orphans
# Old image layers pile up with every deploy.
sudo docker image prune -f >/dev/null
$compose ps

domain=$(sed -n 's/^API_DOMAIN=//p' deploy/.env)
i=0
while [ "$i" -lt 30 ]; do
  if curl -fsS "https://$domain/health" >/dev/null 2>&1; then
    echo "healthy: https://$domain/health"
    $compose logs --since 3m api | grep -o 'LLM ready[^"]*' | tail -1
    exit 0
  fi
  i=$((i + 1))
  sleep 2
done
echo "not healthy after 60 s; see: $compose logs --tail 50 api" >&2
exit 1
