resource "aws_vpc" "main" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_hostnames = true
  tags                 = { Name = "taskboard" }
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id
}

resource "aws_subnet" "public" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.0.1.0/24"
  availability_zone       = data.aws_availability_zones.all.names[0]
  map_public_ip_on_launch = true
  tags                    = { Name = "taskboard-public" }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }
}

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}

locals {
  admin_ports = {
    app        = { ssh = 22 }
    monitoring = { ssh = 22, grafana = 3001, prometheus = 9090 } # Prometheus has no login
    ci         = { ssh = 22, jenkins = 8080, sonarqube = 9000 }
  }
  admin_rules = merge([
    for server in keys(local.servers) : merge([
      for cidr in var.admin_cidrs : {
        for name, port in local.admin_ports[server] : "${server}-${name}-${cidr}" => { server = server, port = port, cidr = cidr }
      }
    ]...)
  ]...)
}

resource "aws_security_group" "server" {
  for_each    = local.servers
  name        = "taskboard-${each.key}"
  description = "TaskBoard ${each.key} server"
  vpc_id      = aws_vpc.main.id
}

resource "aws_vpc_security_group_egress_rule" "all" {
  for_each          = aws_security_group.server
  security_group_id = each.value.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "-1"
}

resource "aws_vpc_security_group_ingress_rule" "admin" {
  for_each          = local.admin_rules
  security_group_id = aws_security_group.server[each.value.server].id
  cidr_ipv4         = each.value.cidr
  from_port         = each.value.port
  to_port           = each.value.port
  ip_protocol       = "tcp"
}

resource "aws_vpc_security_group_ingress_rule" "web" {
  security_group_id = aws_security_group.server["app"].id
  cidr_ipv4         = "0.0.0.0/0"
  from_port         = 80
  to_port           = 80
  ip_protocol       = "tcp"
}

# Only the monitoring server can read metrics: backend, cAdvisor and node-exporter.
resource "aws_vpc_security_group_ingress_rule" "metrics" {
  for_each                     = toset(["3000", "8081", "9100"])
  security_group_id            = aws_security_group.server["app"].id
  referenced_security_group_id = aws_security_group.server["monitoring"].id
  from_port                    = each.value
  to_port                      = each.value
  ip_protocol                  = "tcp"
}
