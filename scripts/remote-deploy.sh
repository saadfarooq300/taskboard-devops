#!/usr/bin/env bash
# Runs in the pipeline: asks AWS Systems Manager to run deploy.sh on the app server.
# Usage: remote-deploy.sh <instance id> <image tag>
set -euo pipefail
id=$(aws ssm send-command --instance-ids "$1" --document-name AWS-RunShellScript \
  --parameters "commands=[\"sudo -iu deploy /opt/taskboard/deploy.sh $2\"]" \
  --query Command.CommandId --output text)
for _ in $(seq 100); do
  sleep 5
  status=$(aws ssm get-command-invocation --command-id "$id" --instance-id "$1" --query Status --output text 2>/dev/null || echo Pending)
  case $status in Pending | InProgress | Delayed) ;; *) break ;; esac
done
aws ssm get-command-invocation --command-id "$id" --instance-id "$1" \
  --query '[StandardOutputContent,StandardErrorContent]' --output text
echo "Deploy status: $status"
[[ $status == Success ]]
