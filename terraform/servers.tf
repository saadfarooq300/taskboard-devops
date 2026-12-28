resource "aws_key_pair" "admin" {
  key_name   = "taskboard"
  public_key = file(pathexpand(var.public_key_path))
}

resource "aws_instance" "server" {
  for_each               = local.servers
  ami                    = data.aws_ssm_parameter.ubuntu.insecure_value
  instance_type          = each.value.type
  subnet_id              = aws_subnet.public.id
  vpc_security_group_ids = [aws_security_group.server[each.key].id]
  key_name               = aws_key_pair.admin.key_name
  iam_instance_profile   = each.key == "app" ? aws_iam_instance_profile.app.name : null

  metadata_options { http_tokens = "required" }
  root_block_device {
    volume_size = each.value.disk
    encrypted   = true
  }
  tags = { Name = "taskboard-${each.key}" }

  # A newer Ubuntu image must not replace a running server.
  lifecycle { ignore_changes = [ami] }
}

resource "aws_ecr_repository" "app" {
  for_each             = toset(["frontend", "backend"])
  name                 = "taskboard-${each.key}"
  image_tag_mutability = "IMMUTABLE"
  force_delete         = true
  image_scanning_configuration { scan_on_push = true }
}

resource "aws_ecr_lifecycle_policy" "keep_recent" {
  for_each   = aws_ecr_repository.app
  repository = each.value.name
  policy = jsonencode({ rules = [{
    rulePriority = 1
    selection    = { tagStatus = "any", countType = "imageCountMoreThan", countNumber = 10 }
    action       = { type = "expire" }
  }] })
}

resource "local_file" "inventory" {
  filename        = "${path.module}/../ansible/inventory.ini"
  file_permission = "0600"
  content = templatefile("${path.module}/inventory.tftpl", {
    servers  = { for name, server in aws_instance.server : name => { public_ip = server.public_ip, private_ip = server.private_ip } }
    registry = local.registry
  })
}
