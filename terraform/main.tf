terraform {
  required_version = ">= 1.10"
  required_providers {
    aws    = { source = "hashicorp/aws", version = "~> 6.0" }
    local  = { source = "hashicorp/local", version = "~> 2.5" }
    random = { source = "hashicorp/random", version = "~> 3.6" }
  }
}

provider "aws" {
  region = var.region
  default_tags { tags = { Project = "taskboard" } }
}

data "aws_caller_identity" "me" {}
data "aws_availability_zones" "all" { state = "available" }
data "aws_ssm_parameter" "ubuntu" {
  name = "/aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id"
}

locals {
  registry = "${data.aws_caller_identity.me.account_id}.dkr.ecr.${var.region}.amazonaws.com"
  servers = merge(
    {
      app        = { type = var.instance_type, disk = 20 }
      monitoring = { type = var.instance_type, disk = 20 }
    },
    # Jenkins and SonarQube need about 8 GB of memory, so this server is optional.
    var.enable_ci_server ? { ci = { type = var.ci_instance_type, disk = 40 } } : {},
  )
}
