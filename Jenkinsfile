// The same scans and tests as GitHub Actions, for the optional Jenkins server.
// GitHub Actions also does the Minikube test, the push and the deploy.
pipeline {
  agent any
  options { disableConcurrentBuilds(); timeout(time: 40, unit: 'MINUTES') }
  triggers { pollSCM('H/5 * * * *') } // the firewall blocks GitHub, so Jenkins asks for changes
  environment {
    IMAGE_TAG      = "${env.GIT_COMMIT}"
    REGISTRY       = 'local'
    COMPOSE_PROJECT_NAME = 'taskboard-ci'
    WEB_PORT       = '8090'
    BASE_URL       = 'http://localhost:8090'
    SONAR_HOST_URL = 'http://localhost:9000'
  }
  stages {
    stage('SonarQube scan') {
      steps {
        withCredentials([string(credentialsId: 'sonar-token', variable: 'SONAR_TOKEN')]) {
          sh 'docker run --rm --network host -v "$PWD:$PWD" -w "$PWD" -v /var/run/docker.sock:/var/run/docker.sock -e SONAR_HOST_URL -e SONAR_TOKEN docker:cli sh -c "apk add -q bash curl jq && bash scripts/sonar-scan.sh"'
        }
      }
    }
    stage('Unit tests') {
      steps { sh 'docker run --rm -v "$PWD/app/backend:/src:ro" node:24 sh -c "cp -r /src /work && cd /work && npm ci && npm test"' }
    }
    stage('Build images') {
      steps {
        sh '''printf 'DB_PASSWORD=%s\\nJWT_SECRET=%s\\n' "$(openssl rand -hex 16)" "$(openssl rand -hex 32)" > .env
              docker compose build'''
      }
    }
    stage('Trivy scan') {
      steps { sh 'bash scripts/trivy-scan.sh' }
    }
    stage('UI tests') {
      steps {
        sh 'docker compose up -d --no-build --wait'
        sh 'docker run --rm --network host -e CI=1 -e BASE_URL -v "$PWD/tests/playwright:/src:ro" node:24 sh -c "cp -r /src /work && cd /work && npm ci && npx playwright install --with-deps chromium && npm test"'
        sh 'docker run --rm --network host --shm-size 1g -e BASE_URL -v "$PWD/tests/python:/src:ro" python:3.12 sh -c "cp -r /src /work && cd /work && apt-get update -qq && apt-get install -yqq chromium chromium-driver > /dev/null && pip install -q --root-user-action=ignore -r requirements.txt && pytest -v --color=no"'
      }
    }
  }
  post {
    always {
      sh 'docker compose down -v || true'
      archiveArtifacts artifacts: 'reports/**', allowEmptyArchive: true
    }
  }
}
