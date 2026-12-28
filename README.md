# TaskBoard: DevOps semester project

TaskBoard is a small 3-tier to-do app. Users can register, log in, and add, edit, complete or delete tasks. Tasks have a priority and a due date, and can be searched, filtered and sorted.
This repository holds the app and the full DevOps setup around it.

| Tier | Technology | Folder |
|---|---|---|
| Frontend | HTML, CSS, JavaScript on Nginx | `app/frontend` |
| Backend | Node.js and Express API | `app/backend` |
| Database | PostgreSQL | official image |

## Architecture

```mermaid
flowchart LR
  dev[Developer] -->|push or pull request| gh[GitHub]
  subgraph ci[GitHub Actions / Jenkins]
    sonar[SonarQube] --> build[Docker build] --> trivy[Trivy] --> ui[Playwright, Selenium, Pylenium] --> push[Push images] --> mini[Minikube test]
  end
  gh --> sonar
  push --> ecr[(AWS ECR)]
  subgraph aws[AWS VPC, made by Terraform, set up by Ansible]
    subgraph app[App server]
      web[Frontend] --> api[Backend] --> db[(PostgreSQL)]
    end
    subgraph mon[Monitoring server]
      prom[Prometheus] --> graf[Grafana]
    end
  end
  mini -->|deploy| app
  ecr --> app
  prom -->|metrics| api
  user[User] --> web
```

## Tools

| Module | Tools | Where |
|---|---|---|
| 1. Version control | Git, GitHub | `main`, `dev` and `feature/*` branches, pull requests |
| 2. Containers | Docker, Compose, ECR, EC2, ECS | `app/*/Dockerfile`, `docker-compose.yml`, `terraform/ecs.tf` |
| 3. Orchestration | Kubernetes, Minikube | `k8s/`, `scripts/k8s-demo.sh` |
| 4. Automation | Terraform, Ansible | `terraform/`, `ansible/` |
| 5. CI/CD | GitHub Actions, Jenkins | `.github/workflows/pipeline.yml`, `Jenkinsfile` |
| 6. Testing | Playwright, Selenium, Pylenium | `tests/` |
| 7. Monitoring | Prometheus, Grafana | `monitoring/` |
| 8. DevSecOps | SonarQube, Trivy | `scripts/sonar-scan.sh`, `scripts/trivy-scan.sh` |

## Run on your computer

You need Docker.

1. Copy `.env.example` to `.env` and change both values.
2. Run `docker compose up -d --build --wait`.
3. Open http://localhost:8080.

Without Docker, for a quick look (data is lost when it stops):

```
cd app/backend && npm ci && cd ../..
node tests/local-stack.mjs
```

### Tests

The app must be running first (except for the unit tests).

```
cd app/backend && npm test
cd tests/playwright && npm ci && npx playwright install chromium && npm test
cd tests/python && pip install -r requirements.txt && pytest
```

### Monitoring

1. Copy `monitoring/.env.example` to `monitoring/.env` and set a password.
2. Run `docker compose -f monitoring/docker-compose.yml up -d`.
3. Open Grafana at http://localhost:3001 (user `admin`) and Prometheus at http://localhost:9090.

Server and container graphs are empty locally. They fill on AWS, where the exporters run.
Alerts (app down, high CPU, many errors) show in Prometheus and on the dashboard. They do not send email.

### Kubernetes with Minikube

```
minikube start
docker compose build
minikube image load local/taskboard-backend:dev
minikube image load local/taskboard-frontend:dev
bash scripts/k8s-demo.sh
minikube service frontend -n taskboard
```

The script deploys the app, scales the backend from 2 to 4 pods, then crashes and deletes a pod to show self-healing.

## Run on AWS

This creates two `t3.small` servers, which cost money or use free credits while they exist.
You need Terraform, Ansible and an AWS login, on Linux, macOS, WSL or AWS CloudShell.

1. Make a key: `ssh-keygen -t ed25519 -f ~/.ssh/taskboard`.
2. In `terraform/`, copy `terraform.tfvars.example` to `terraform.tfvars` and fill it in.
3. Run `terraform init`, then `terraform apply`. This also writes the Ansible inventory.
4. In `ansible/`, run `ansible-playbook site.yml`. It sets up both servers.
5. In GitHub, add the values from `terraform output github_variables` as repository variables.
6. Push to `main`. The pipeline pushes the images and deploys the app.

The Grafana password is in `ansible/credentials/grafana_password`.

Extra options in `terraform.tfvars`:

- `enable_ecs = true` and `ecs_image_tag = "<commit>"` also run the app on ECS Fargate.
- `create_github_oidc = false` if the AWS account already has a GitHub OIDC provider.
- `enable_ci_server = true` adds a Jenkins and SonarQube server. Run the playbook again. It creates the `taskboard` job and starts the first build. Open the address from `terraform output jenkins_url` (user `admin`, password in `ansible/credentials/jenkins_password`).

**Delete everything when finished:** `terraform destroy`.

## Pipeline

It runs on every pull request and on pushes to `main` and `dev`. Any failed step stops it.

1. SonarQube scans the code. A critical bug or vulnerability fails the build.
   One rule is switched off for one file: the servers have public addresses on purpose (see `sonar-project.properties`).
2. Terraform and Ansible files are checked.
3. Unit tests run, images are built, and Trivy scans them. A critical issue with a fix fails the build.
4. Playwright, Selenium and Pylenium test the running app.
5. On `main`, images are pushed to ECR.
6. The app is deployed to Minikube to test the Kubernetes files.
7. On `main`, the app is deployed to AWS. If the new version fails, the old one comes back.

GitHub logs in to AWS with a short-lived token, so no AWS key is stored in GitHub.
Monitoring runs on its own server, so it keeps working if the pipeline fails.

## Branches

- `main`: working version, deployed to AWS
- `dev`: work in progress
- `feature/*`: one change each, merged by pull request after review
