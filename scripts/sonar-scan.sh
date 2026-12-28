#!/usr/bin/env bash
# Scans the code with SonarQube. Fails on a failed quality gate, or on any
# blocker/critical bug or vulnerability. Needs SONAR_HOST_URL and SONAR_TOKEN.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p reports
# Run the unit tests with coverage, so SonarQube can check that new code is tested.
docker run --rm -v "$PWD:/repo" node:24 bash -euc '
  cp -r /repo/app/backend /work && cd /work && npm ci --silent
  node --test --experimental-test-coverage --test-coverage-include="src/**" \
    --test-reporter=dot --test-reporter-destination=stdout \
    --test-reporter=lcov --test-reporter-destination=lcov.info
  sed "s#^SF:#SF:app/backend/#" lcov.info > /repo/reports/lcov.info'
docker run --rm --network host -u "$(id -u):$(id -g)" -e SONAR_HOST_URL -e SONAR_TOKEN \
  -e SONAR_USER_HOME=/tmp/sonar -e SCANNER_WORKDIR_PATH=/tmp/sonar-work -v "$PWD:/usr/src" sonarsource/sonar-scanner-cli:12.5 \
  -Dsonar.qualitygate.wait=true
api() { curl -fsS -u "$SONAR_TOKEN:" "$SONAR_HOST_URL/api/$1"; }
api "measures/component?component=taskboard&metricKeys=bugs,vulnerabilities,code_smells,security_hotspots,duplicated_lines_density,ncloc" > reports/sonar-measures.json
api "issues/search?componentKeys=taskboard&resolved=false&ps=500" > reports/sonar-issues.json
jq -r '.component.measures[] | "\(.metric): \(.value)"' reports/sonar-measures.json
jq -r '.issues[] | "\(.severity) \(.type) \(.component | sub("^taskboard:"; "")):\(.line // "-") \(.message) [\(.rule)]"' reports/sonar-issues.json
critical=$(jq '[.issues[] | select((.severity == "BLOCKER" or .severity == "CRITICAL") and (.type == "BUG" or .type == "VULNERABILITY"))] | length' reports/sonar-issues.json)
echo "Critical bugs and vulnerabilities: $critical"
if [[ -n ${GITHUB_STEP_SUMMARY:-} ]]; then
  {
    echo '### SonarQube'
    echo '| Measure | Value |'
    echo '|---|---|'
    jq -r '.component.measures[] | "| \(.metric) | \(.value) |"' reports/sonar-measures.json
    echo "| critical bugs and vulnerabilities | $critical |"
  } >> "$GITHUB_STEP_SUMMARY"
fi
[[ $critical == 0 ]]
