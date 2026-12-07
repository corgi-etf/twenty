locals {
  dialer_application_universal_identifier = "4283439d-d91e-4af0-9c51-611f3daf9eb5"
  dialer_pipeline_name                    = "${local.name_prefix}-dialer-release"
  dialer_pipeline_artifact_prefix         = substr(local.dialer_pipeline_name, 0, 20)
  dialer_evidence_prefix                  = "dialer-releases"
}

resource "aws_cloudwatch_log_group" "dialer_package" {
  name              = "/aws/codebuild/${local.name_prefix}-dialer-package"
  retention_in_days = 90
}

resource "aws_cloudwatch_log_group" "dialer_deploy" {
  name              = "/aws/codebuild/${local.name_prefix}-dialer-deploy"
  retention_in_days = 90
}

resource "aws_secretsmanager_secret" "dialer_deploy" {
  name                    = "crm/production/corgi-dialer-deploy"
  description             = "Empty container for the short-scoped Twenty application deployment API key"
  recovery_window_in_days = 30

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_codebuild_project" "dialer_package" {
  name           = "${local.name_prefix}-dialer-package"
  description    = "Tests an immutable Corgi Dialer release and archives its native Twenty package"
  service_role   = aws_iam_role.dialer_package.arn
  build_timeout  = 60
  queued_timeout = 60

  artifacts {
    type = "CODEPIPELINE"
  }

  source {
    type      = "CODEPIPELINE"
    buildspec = file("${path.module}/buildspecs/dialer-package.yml")
  }

  environment {
    type                        = "LINUX_CONTAINER"
    compute_type                = "BUILD_GENERAL1_MEDIUM"
    image                       = "aws/codebuild/standard:8.0"
    image_pull_credentials_type = "CODEBUILD"
    privileged_mode             = true

    environment_variable {
      name  = "EXPECTED_AWS_ACCOUNT"
      value = var.aws_account_id
    }

    environment_variable {
      name  = "CRM_TWENTY_VERSION"
      value = var.crm_twenty_version
    }

    environment_variable {
      name  = "DIALER_APP_ID"
      value = local.dialer_application_universal_identifier
    }

    environment_variable {
      name  = "DIALER_SOURCE_REPOSITORY"
      value = var.dialer_github_repository
    }

    environment_variable {
      name  = "DIALER_PACKAGE_UPSTREAM_REPOSITORY"
      value = var.dialer_package_upstream_repository
    }

    environment_variable {
      name  = "EVIDENCE_BUCKET"
      value = aws_s3_bucket.maintenance.id
    }

    environment_variable {
      name  = "EVIDENCE_PREFIX"
      value = local.dialer_evidence_prefix
    }
  }

  logs_config {
    cloudwatch_logs {
      group_name  = aws_cloudwatch_log_group.dialer_package.name
      stream_name = "build"
    }
  }

  depends_on = [aws_iam_role_policy.dialer_package]
}

resource "aws_codebuild_project" "dialer_deploy" {
  name           = "${local.name_prefix}-dialer-deploy"
  description    = "Installs one checksummed Corgi Dialer package into production Twenty"
  service_role   = aws_iam_role.dialer_deploy.arn
  build_timeout  = 20
  queued_timeout = 60

  artifacts {
    type = "CODEPIPELINE"
  }

  source {
    type      = "CODEPIPELINE"
    buildspec = file("${path.module}/buildspecs/dialer-deploy.yml")
  }

  environment {
    type                        = "LINUX_CONTAINER"
    compute_type                = "BUILD_GENERAL1_SMALL"
    image                       = "aws/codebuild/standard:8.0"
    image_pull_credentials_type = "CODEBUILD"
    privileged_mode             = false

    environment_variable {
      name  = "EXPECTED_AWS_ACCOUNT"
      value = var.aws_account_id
    }

    environment_variable {
      name  = "CRM_TWENTY_VERSION"
      value = var.crm_twenty_version
    }

    environment_variable {
      name  = "DIALER_APP_ID"
      value = local.dialer_application_universal_identifier
    }

    environment_variable {
      name  = "DIALER_SOURCE_REPOSITORY"
      value = var.dialer_github_repository
    }

    environment_variable {
      name  = "DIALER_PACKAGE_UPSTREAM_REPOSITORY"
      value = var.dialer_package_upstream_repository
    }

    environment_variable {
      name  = "TWENTY_URL"
      value = "https://${var.domain_name}"
    }

    environment_variable {
      name  = "EVIDENCE_BUCKET"
      value = aws_s3_bucket.maintenance.id
    }

    environment_variable {
      name  = "EVIDENCE_PREFIX"
      value = local.dialer_evidence_prefix
    }

    environment_variable {
      name  = "TWENTY_API_KEY"
      type  = "SECRETS_MANAGER"
      value = aws_secretsmanager_secret.dialer_deploy.arn
    }
  }

  logs_config {
    cloudwatch_logs {
      group_name  = aws_cloudwatch_log_group.dialer_deploy.name
      stream_name = "deploy"
    }
  }

  depends_on = [aws_iam_role_policy.dialer_deploy]
}

resource "aws_codepipeline" "dialer_release" {
  name           = local.dialer_pipeline_name
  role_arn       = aws_iam_role.dialer_pipeline.arn
  pipeline_type  = "V2"
  execution_mode = "QUEUED"

  artifact_store {
    location = aws_s3_bucket.maintenance.id
    type     = "S3"
  }

  stage {
    name = "Source"

    action {
      name             = "DialerRelease"
      category         = "Source"
      owner            = "AWS"
      provider         = "CodeStarSourceConnection"
      version          = "1"
      output_artifacts = ["DialerSource"]
      namespace        = "SourceVariables"

      configuration = {
        BranchName    = var.dialer_release_branch
        ConnectionArn = var.dialer_github_connection_arn
        # Keep default branch-push detection off. When enabled, the V2 trigger
        # below is the only automatic path and is filtered to release tags.
        DetectChanges        = "false"
        FullRepositoryId     = var.dialer_github_repository
        OutputArtifactFormat = "CODEBUILD_CLONE_REF"
      }
    }
  }

  stage {
    name = "Package"

    action {
      name             = "VerifyPackage"
      category         = "Build"
      owner            = "AWS"
      provider         = "CodeBuild"
      version          = "1"
      input_artifacts  = ["DialerSource"]
      output_artifacts = ["VerifiedDialerPackage"]

      configuration = {
        ProjectName = aws_codebuild_project.dialer_package.name
        EnvironmentVariables = jsonencode([
          {
            name  = "EXPECTED_SOURCE_SHA"
            type  = "PLAINTEXT"
            value = "#{SourceVariables.CommitId}"
          },
        ])
      }
    }
  }

  dynamic "stage" {
    for_each = var.dialer_release_deploy_enabled ? [1] : []

    content {
      name = "Deploy"

      action {
        name            = "InstallExactVersion"
        category        = "Build"
        owner           = "AWS"
        provider        = "CodeBuild"
        version         = "1"
        input_artifacts = ["VerifiedDialerPackage"]

        configuration = {
          ProjectName = aws_codebuild_project.dialer_deploy.name
        }
      }
    }
  }

  dynamic "trigger" {
    for_each = var.dialer_release_auto_trigger_enabled ? [1] : []

    content {
      provider_type = "CodeStarSourceConnection"

      git_configuration {
        source_action_name = "DialerRelease"

        push {
          tags {
            includes = ["v[0-9]*.[0-9]*.[0-9]*"]
            excludes = ["v*-*"]
          }
        }
      }
    }
  }

  depends_on = [aws_iam_role_policy.dialer_pipeline]
}
