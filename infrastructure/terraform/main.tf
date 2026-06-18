# ============================================================================
# INTELLIWAVESTOCKAPP - TERRAFORM INFRASTRUCTURE
# AWS Production Environment
# ============================================================================

terraform {
  required_version = ">= 1.5.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.23"
    }
    helm = {
      source  = "hashicorp/helm"
      version = "~> 2.11"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.5"
    }
  }

  backend "s3" {
    bucket         = "intelliwave-terraform-state"
    key            = "production/terraform.tfstate"
    region         = "us-east-1"
    encrypt        = true
    dynamodb_table = "intelliwave-terraform-locks"
  }
}

provider "aws" {
  region = var.aws_region
}

provider "kubernetes" {
  host                   = module.eks.cluster_endpoint
  cluster_ca_certificate = base64decode(module.eks.cluster_certificate_authority_data)
  exec {
    api_version = "client.authentication.k8s.io/v1beta1"
    command     = "aws"
    args        = ["eks", "get-token", "--cluster-name", module.eks.cluster_name]
  }
}

provider "helm" {
  kubernetes {
    host                   = module.eks.cluster_endpoint
    cluster_ca_certificate = base64decode(module.eks.cluster_certificate_authority_data)
    exec {
      api_version = "client.authentication.k8s.io/v1beta1"
      command     = "aws"
      args        = ["eks", "get-token", "--cluster-name", module.eks.cluster_name]
    }
  }
}

# ============================================================================
# VPC
# ============================================================================
module "vpc" {
  source = "terraform-aws-modules/vpc/aws"
  version = "5.1.0"

  name = "intelliwave-vpc"
  cidr = "10.0.0.0/16"

  azs             = ["us-east-1a", "us-east-1b", "us-east-1c"]
  private_subnets = ["10.0.1.0/24", "10.0.2.0/24", "10.0.3.0/24"]
  public_subnets  = ["10.0.101.0/24", "10.0.102.0/24", "10.0.103.0/24"]

  enable_nat_gateway     = true
  single_nat_gateway     = false
  enable_vpn_gateway     = false
  enable_dns_hostnames   = true
  enable_dns_support     = true

  tags = {
    Environment = "production"
    Project     = "IntelliWaveStockApp"
  }
}

# ============================================================================
# EKS CLUSTER
# ============================================================================
module "eks" {
  source  = "terraform-aws-modules/eks/aws"
  version = "19.16.0"

  cluster_name    = "intelliwave-prod"
  cluster_version = "1.28"

  vpc_id     = module.vpc.vpc_id
  subnet_ids = module.vpc.private_subnets

  cluster_endpoint_public_access  = true
  cluster_endpoint_private_access = true

  enable_irsa = true

  eks_managed_node_groups = {
    general = {
      desired_size = 3
      min_size     = 3
      max_size     = 10

      instance_types = ["t3.xlarge"]
      capacity_type  = "ON_DEMAND"

      disk_size = 100

      labels = {
        role = "general"
      }

      tags = {
        Environment = "production"
      }
    }

    memory = {
      desired_size = 2
      min_size     = 2
      max_size     = 5

      instance_types = ["r6i.xlarge"]
      capacity_type  = "ON_DEMAND"

      labels = {
        role = "memory"
      }

      taints = {
        memory = {
          key    = "memory"
          value  = "true"
          effect = "NO_SCHEDULE"
        }
      }
    }
  }

  tags = {
    Environment = "production"
    Project     = "IntelliWaveStockApp"
  }
}

# ============================================================================
# RDS POSTGRESQL
# ============================================================================
module "rds" {
  source  = "terraform-aws-modules/rds/aws"
  version = "6.1.0"

  identifier = "intelliwave-prod"

  engine               = "postgres"
  engine_version       = "16.1"
  family               = "postgres16"
  major_engine_version = "16"
  instance_class       = "db.r6g.xlarge"

  allocated_storage     = 100
  max_allocated_storage = 500
  storage_encrypted     = true
  storage_type          = "gp3"

  db_name  = "intelliwave"
  username = "intelliwave_admin"
  port     = 5432

  multi_az               = true
  publicly_accessible    = false
  create_db_subnet_group = true
  subnet_ids             = module.vpc.database_subnets

  vpc_security_group_ids = [module.rds_security_group.security_group_id]

  maintenance_window      = "sun:04:00-sun:05:00"
  backup_window           = "03:00-04:00"
  backup_retention_period = 30

  enabled_cloudwatch_logs_exports = ["postgresql"]
  create_cloudwatch_log_group     = true

  deletion_protection = true
  skip_final_snapshot = false
  final_snapshot_identifier_prefix = "intelliwave-final"

  performance_insights_enabled          = true
  performance_insights_retention_period = 7
  monitoring_interval                   = 60
  monitoring_role_name                  = "intelliwave-rds-monitoring"

  parameters = [
    {
      name  = "max_connections"
      value = "200"
    },
    {
      name  = "shared_buffers"
      value = "1048576"
    },
    {
      name  = "effective_cache_size"
      value = "3145728"
    },
    {
      name  = "work_mem"
      value = "16384"
    },
    {
      name  = "maintenance_work_mem"
      value = "262144"
    },
    {
      name  = "random_page_cost"
      value = "1.1"
    },
  ]

  tags = {
    Environment = "production"
    Project     = "IntelliWaveStockApp"
  }
}

module "rds_security_group" {
  source  = "terraform-aws-modules/security-group/aws"
  version = "5.1.0"

  name        = "intelliwave-rds-sg"
  description = "Security group for RDS PostgreSQL"
  vpc_id      = module.vpc.vpc_id

  ingress_with_cidr_blocks = [
    {
      from_port   = 5432
      to_port     = 5432
      protocol    = "tcp"
      description = "PostgreSQL access from VPC"
      cidr_blocks = module.vpc.vpc_cidr_block
    },
  ]
}

# ============================================================================
# ELASTICACHE REDIS
# ============================================================================
module "redis" {
  source  = "terraform-aws-modules/elasticache/aws"
  version = "1.4.0"

  cluster_id               = "intelliwave-prod"
  engine                   = "redis"
  engine_version           = "7.1"
  node_type                = "cache.r6g.large"
  num_cache_clusters       = 3
  port                     = 6379
  parameter_group_name     = "default.redis7.cluster.on"
  automatic_failover_enabled = true
  multi_az_enabled         = true

  subnet_ids          = module.vpc.database_subnets
  security_group_ids  = [module.redis_security_group.security_group_id]

  at_rest_encryption_enabled  = true
  transit_encryption_enabled  = true

  snapshot_retention_limit = 7
  snapshot_window          = "04:00-05:00"
  maintenance_window       = "sun:05:00-sun:06:00"

  tags = {
    Environment = "production"
    Project     = "IntelliWaveStockApp"
  }
}

module "redis_security_group" {
  source  = "terraform-aws-modules/security-group/aws"
  version = "5.1.0"

  name        = "intelliwave-redis-sg"
  description = "Security group for ElastiCache Redis"
  vpc_id      = module.vpc.vpc_id

  ingress_with_cidr_blocks = [
    {
      from_port   = 6379
      to_port     = 6379
      protocol    = "tcp"
      description = "Redis access from VPC"
      cidr_blocks = module.vpc.vpc_cidr_block
    },
  ]
}

# ============================================================================
# S3 BUCKETS
# ============================================================================
module "s3_uploads" {
  source  = "terraform-aws-modules/s3-bucket/aws"
  version = "3.15.0"

  bucket = "intelliwave-uploads-prod"
  acl    = "private"

  versioning = {
    enabled = true
  }

  server_side_encryption_configuration = {
    rule = {
      apply_server_side_encryption_by_default = {
        sse_algorithm = "AES256"
      }
    }
  }

  lifecycle_rule = [
    {
      id      = "expire-old-versions"
      enabled = true
      noncurrent_version_expiration = {
        days = 90
      }
    },
  ]

  cors_rule = [
    {
      allowed_methods = ["GET", "PUT", "POST"]
      allowed_origins = ["https://app.intelliwave.app", "https://*.intelliwave.app"]
      allowed_headers = ["*"]
      max_age_seconds = 3600
    },
  ]

  tags = {
    Environment = "production"
    Project     = "IntelliWaveStockApp"
  }
}

# ============================================================================
# CLOUDFRONT CDN
# ============================================================================
module "cdn" {
  source  = "terraform-aws-modules/cloudfront/aws"
  version = "2.9.0"

  comment = "IntelliWave CDN"
  enabled = true

  origin = [
    {
      domain_name = module.s3_uploads.s3_bucket_bucket_regional_domain_name
      origin_id   = "S3-Origin"
      s3_origin_config = {
        origin_access_identity = aws_cloudfront_origin_access_identity.cdn.cloudfront_access_identity_path
      }
    },
    {
      domain_name = "api.intelliwave.app"
      origin_id   = "API-Origin"
      custom_origin_config = {
        http_port              = 80
        https_port             = 443
        origin_protocol_policy = "https-only"
        origin_ssl_protocols   = ["TLSv1.2"]
      }
    },
  ]

  default_cache_behavior = {
    target_origin_id       = "S3-Origin"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true
    min_ttl                = 0
    default_ttl            = 3600
    max_ttl                = 86400
  }

  ordered_cache_behavior = [
    {
      path_pattern           = "/api/*"
      target_origin_id       = "API-Origin"
      viewer_protocol_policy = "redirect-to-https"
      allowed_methods        = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
      cached_methods         = ["GET", "HEAD"]
      compress               = true
      min_ttl                = 0
      default_ttl            = 0
      max_ttl                = 0
    },
  ]

  viewer_certificate = {
    acm_certificate_arn      = module.acm.acm_certificate_arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }

  custom_error_response = [
    {
      error_code         = 404
      response_code      = 200
      response_page_path = "/index.html"
    },
  ]

  tags = {
    Environment = "production"
    Project     = "IntelliWaveStockApp"
  }
}

resource "aws_cloudfront_origin_access_identity" "cdn" {
  comment = "IntelliWave CDN OAI"
}

# ============================================================================
# ACM CERTIFICATE
# ============================================================================
module "acm" {
  source  = "terraform-aws-modules/acm/aws"
  version = "4.3.0"

  domain_name = "intelliwave.app"
  zone_id     = data.aws_route53_zone.main.zone_id

  subject_alternative_names = [
    "*.intelliwave.app",
    "api.intelliwave.app",
    "app.intelliwave.app",
  ]

  wait_for_validation = true

  tags = {
    Environment = "production"
    Project     = "IntelliWaveStockApp"
  }
}

data "aws_route53_zone" "main" {
  name         = "intelliwave.app."
  private_zone = false
}

# ============================================================================
# WAF - WEB APPLICATION FIREWALL
# ============================================================================
resource "aws_wafv2_web_acl" "main" {
  name        = "intelliwave-waf"
  description = "WAF for IntelliWaveStockApp"
  scope       = "CLOUDFRONT"

  default_action {
    allow {}
  }

  # AWS Managed Rules
  rule {
    name     = "AWSManagedRulesCommonRuleSet"
    priority = 1

    override_action {
      none {}
    }

    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesCommonRuleSet"
        vendor_name = "AWS"
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name               = "AWSManagedRulesCommonRuleSet"
      sampled_requests_enabled  = true
    }
  }

  rule {
    name     = "AWSManagedRulesSQLiRuleSet"
    priority = 2

    override_action {
      none {}
    }

    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesSQLiRuleSet"
        vendor_name = "AWS"
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name               = "AWSManagedRulesSQLiRuleSet"
      sampled_requests_enabled  = true
    }
  }

  rule {
    name     = "AWSManagedRulesKnownBadInputsRuleSet"
    priority = 3

    override_action {
      none {}
    }

    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesKnownBadInputsRuleSet"
        vendor_name = "AWS"
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name               = "AWSManagedRulesKnownBadInputsRuleSet"
      sampled_requests_enabled  = true
    }
  }

  # Rate limiting rule
  rule {
    name     = "RateLimit"
    priority = 4

    action {
      block {}
    }

    statement {
      rate_based_statement {
        limit              = 1000
        aggregate_key_type = "IP"
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name               = "RateLimit"
      sampled_requests_enabled  = true
    }
  }

  # Geo-blocking (optional)
  rule {
    name     = "GeoBlockHighRisk"
    priority = 5

    action {
      block {}
    }

    statement {
      geo_match_statement {
        country_codes = ["KP", "IR", "SY"]
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name               = "GeoBlockHighRisk"
      sampled_requests_enabled  = true
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name               = "IntelliWaveWAF"
    sampled_requests_enabled  = true
  }

  tags = {
    Environment = "production"
    Project     = "IntelliWaveStockApp"
  }
}

resource "aws_wafv2_web_acl_association" "cloudfront" {
  resource_arn = module.cdn.cloudfront_distribution_arn
  web_acl_arn  = aws_wafv2_web_acl.main.arn
}