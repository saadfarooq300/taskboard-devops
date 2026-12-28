#!/usr/bin/env bash
# Deploys to the current Kubernetes cluster and shows storage, scaling and self-healing.
set -euo pipefail
cd "$(dirname "$0")/.."
k() { kubectl -n taskboard "$@"; }
if [[ ! -f k8s/secret.env ]]; then
  printf 'DB_PASSWORD=%s\nJWT_SECRET=%s\n' "$(openssl rand -hex 16)" "$(openssl rand -hex 32)" > k8s/secret.env
fi
kubectl apply -k k8s
for name in db backend frontend; do k rollout status "deployment/$name" --timeout=240s; done
k get pods,services,pvc

echo "== Scaling: backend from 2 to 4 pods"
k scale deployment/backend --replicas=4
k rollout status deployment/backend --timeout=120s
k get pods -l app=backend

echo "== Self-healing: stop the server process inside one pod"
pod=$(k get pods -l app=backend -o jsonpath='{.items[0].metadata.name}')
k exec "$pod" -- kill 1 || true
for _ in $(seq 60); do
  restarts=$(k get pod "$pod" -o jsonpath='{.status.containerStatuses[0].restartCount}')
  [[ $restarts -ge 1 ]] && break
  sleep 1
done
k wait --for=condition=Ready "pod/$pod" --timeout=120s
k get pods -l app=backend
[[ $restarts -ge 1 ]]

echo "== Self-healing: delete one pod, Kubernetes makes a new one"
k delete pod "$pod"
k rollout status deployment/backend --timeout=120s
k get pods -l app=backend
