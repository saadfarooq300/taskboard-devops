output "app_url" { value = "http://${aws_instance.server["app"].public_ip}" }
output "grafana_url" { value = "http://${aws_instance.server["monitoring"].public_ip}:3001" }
output "prometheus_url" { value = "http://${aws_instance.server["monitoring"].public_ip}:9090" }
output "jenkins_url" { value = var.enable_ci_server ? "http://${aws_instance.server["ci"].public_ip}:8080" : null }
output "github_variables" {
  description = "Add these in GitHub: Settings > Secrets and variables > Actions > Variables"
  value = {
    AWS_REGION      = var.region
    AWS_ROLE_ARN    = aws_iam_role.github.arn
    APP_INSTANCE_ID = aws_instance.server["app"].id
    REGISTRY        = local.registry
  }
}
