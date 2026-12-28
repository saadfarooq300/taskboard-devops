# Optional demo: the same three containers as one ECS Fargate task.
# Its database lives inside the task, so the data is lost when the task stops.
locals {
  ecs = var.enable_ecs ? { main = true } : {}
  ecs_logs = { for name in ["frontend", "backend", "db"] : name => {
    logDriver = "awslogs"
    options = {
      awslogs-group         = "/ecs/taskboard"
      awslogs-region        = var.region
      awslogs-stream-prefix = name
    }
  } }
}

resource "random_password" "ecs" {
  for_each = var.enable_ecs ? toset(["db", "jwt"]) : toset([])
  length   = 40
  special  = false
}

resource "aws_ssm_parameter" "ecs" {
  for_each = random_password.ecs
  name     = "/taskboard/ecs/${each.key}"
  type     = "SecureString"
  value    = each.value.result
}

resource "aws_cloudwatch_log_group" "ecs" {
  for_each          = local.ecs
  name              = "/ecs/taskboard"
  retention_in_days = 14
}

resource "aws_iam_role" "ecs" {
  for_each = local.ecs
  name     = "taskboard-ecs-execution"
  assume_role_policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = "sts:AssumeRole", Principal = { Service = "ecs-tasks.amazonaws.com" } }]
  })
}

resource "aws_iam_role_policy_attachment" "ecs" {
  for_each   = local.ecs
  role       = aws_iam_role.ecs["main"].name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

resource "aws_iam_role_policy" "ecs_secrets" {
  for_each = local.ecs
  name     = "read-secrets"
  role     = aws_iam_role.ecs["main"].id
  policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = "ssm:GetParameters", Resource = [for p in aws_ssm_parameter.ecs : p.arn] }]
  })
}

resource "aws_security_group" "ecs" {
  for_each    = local.ecs
  name        = "taskboard-ecs"
  description = "TaskBoard on ECS"
  vpc_id      = aws_vpc.main.id
  ingress {
    from_port   = 8080
    to_port     = 8080
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_ecs_cluster" "main" {
  for_each = local.ecs
  name     = "taskboard"
}

resource "aws_ecs_task_definition" "app" {
  for_each                 = local.ecs
  family                   = "taskboard"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 512
  memory                   = 1024
  execution_role_arn       = aws_iam_role.ecs["main"].arn

  container_definitions = jsonencode([
    {
      name             = "db"
      image            = "public.ecr.aws/docker/library/postgres:17-alpine"
      essential        = true
      environment      = [{ name = "POSTGRES_USER", value = "taskboard" }]
      secrets          = [{ name = "POSTGRES_PASSWORD", valueFrom = aws_ssm_parameter.ecs["db"].arn }]
      logConfiguration = local.ecs_logs.db
    },
    {
      name      = "backend"
      image     = "${local.registry}/taskboard-backend:${var.ecs_image_tag}"
      essential = true
      environment = [
        { name = "PGHOST", value = "127.0.0.1" },
        { name = "PGUSER", value = "taskboard" },
        { name = "PGDATABASE", value = "taskboard" },
      ]
      secrets = [
        { name = "PGPASSWORD", valueFrom = aws_ssm_parameter.ecs["db"].arn },
        { name = "JWT_SECRET", valueFrom = aws_ssm_parameter.ecs["jwt"].arn },
      ]
      logConfiguration = local.ecs_logs.backend
    },
    {
      name             = "frontend"
      image            = "${local.registry}/taskboard-frontend:${var.ecs_image_tag}"
      essential        = true
      environment      = [{ name = "BACKEND_HOST", value = "127.0.0.1:3000" }]
      portMappings     = [{ containerPort = 8080 }]
      logConfiguration = local.ecs_logs.frontend
    },
  ])

  lifecycle {
    precondition {
      condition     = var.ecs_image_tag != ""
      error_message = "Set ecs_image_tag to a commit SHA that the pipeline has pushed to ECR."
    }
  }
}

resource "aws_ecs_service" "app" {
  for_each        = local.ecs
  name            = "taskboard"
  cluster         = aws_ecs_cluster.main["main"].id
  task_definition = aws_ecs_task_definition.app["main"].arn
  desired_count   = 1
  launch_type     = "FARGATE"
  network_configuration {
    subnets          = [aws_subnet.public.id]
    security_groups  = [aws_security_group.ecs["main"].id]
    assign_public_ip = true
  }
}
