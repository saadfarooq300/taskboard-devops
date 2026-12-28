variable "region" {
  type    = string
  default = "ap-south-1"
}
variable "github_repo" {
  description = "GitHub repository allowed to deploy, as owner@owner-id/name@repo-id. The IDs are in https://api.github.com/repos/OWNER/NAME"
  type        = string
  validation {
    condition     = can(regex("^[^/@]+@[0-9]+/[^/@]+@[0-9]+$", var.github_repo))
    error_message = "Use owner@owner-id/name@repo-id. GitHub puts these IDs in its login token."
  }
}
variable "admin_cidrs" {
  description = "Addresses allowed to use SSH, Grafana, Prometheus, Jenkins and SonarQube, e.g. [\"203.0.113.7/32\"]"
  type        = list(string)
  validation {
    condition     = !contains(var.admin_cidrs, "0.0.0.0/0")
    error_message = "Do not open the admin ports to the whole internet."
  }
}
variable "public_key_path" {
  type    = string
  default = "~/.ssh/taskboard.pub"
}
variable "instance_type" {
  type    = string
  default = "t3.small"
}
variable "ci_instance_type" {
  type    = string
  default = "m7i-flex.large"
}
variable "enable_ci_server" {
  description = "Create the Jenkins and SonarQube server"
  type        = bool
  default     = false
}
variable "enable_ecs" {
  description = "Also run the app on ECS Fargate"
  type        = bool
  default     = false
}
variable "ecs_image_tag" {
  description = "Image tag for ECS (a commit SHA already pushed to ECR)"
  type        = string
  default     = ""
}
variable "create_github_oidc" {
  description = "Set to false if the AWS account already has a GitHub OIDC provider"
  type        = bool
  default     = true
}
