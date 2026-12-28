#!/usr/bin/env bash
# Scans both images. Saves a full report, then fails on critical issues that have a fix.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p reports
trivy() {
  docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v trivy-cache:/root/.cache aquasec/trivy:0.77.0 image --quiet "$@"
}
failed=0
for name in backend frontend; do
  image="${REGISTRY:-local}/taskboard-$name:${IMAGE_TAG:-dev}"
  trivy --table-mode detailed --severity HIGH,CRITICAL "$image" | tee "reports/trivy-$name.txt"
  # Trivy prints nothing for a clean image.
  [[ -s reports/trivy-$name.txt ]] || echo "taskboard-$name: no high or critical vulnerabilities" | tee "reports/trivy-$name.txt"
  trivy --severity CRITICAL --ignore-unfixed --exit-code 1 "$image" > /dev/null || { echo "Critical issue in $image"; failed=1; }
done
exit $failed
