// The same checks as GitHub Actions, for the optional Jenkins server.
// Needs a "sonar-token" secret text credential. GitHub Actions does the push and deploy.
pipeline {
  agent any
  options { disableConcurrentBuilds(); timeout(time: 40, unit: 'MINUTES') }
  triggers { githubPush() }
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
