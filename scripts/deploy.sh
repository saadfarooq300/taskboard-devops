#!/usr/bin/env bash
# Runs on the app server: deploy.sh <image tag>. Goes back to the old version if the new one fails.
set -euo pipefail
cd "$(dirname "$0")"
tag=${1:?usage: deploy.sh <image tag>}
[[ $tag =~ ^[A-Za-z0-9_.-]+$ ]] || { echo "Bad image tag" >&2; exit 2; }
previous=$(cat current-tag 2>/dev/null || true)

start() {
  IMAGE_TAG=$1 docker compose pull --quiet && IMAGE_TAG=$1 docker compose up -d --no-build --wait --wait-timeout 180
}

if start "$tag"; then
  echo "$tag" > current-tag
  echo "Deployed $tag"
else
  echo "Deploying $tag failed" >&2
  if [[ -n $previous ]]; then
    start "$previous" && echo "Went back to $previous" >&2
  fi
  exit 1
fi
