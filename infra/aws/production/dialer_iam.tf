data "aws_iam_policy_document" "codebuild_assume_role" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["codebuild.amazonaws.com"]
    }
  }
}

data "aws_iam_policy_document" "codepipeline_assume_role" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["codepipeline.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "dialer_package" {
  name               = "${local.name_prefix}-dialer-package"
  description        = "Builds and verifies immutable Corgi Dialer packages without production secrets"
  assume_role_policy = data.aws_iam_policy_document.codebuild_assume_role.json
}

data "aws_iam_policy_document" "dialer_package" {
  statement {
    sid    = "WritePackageBuildLogs"
    effect = "Allow"
    actions = [
      "logs:CreateLogStream",
      "logs:PutLogEvents",
    ]
    resources = ["${aws_cloudwatch_log_group.dialer_package.arn}:*"]
  }

  statement {
    sid       = "CloneOnlyDialerSource"
    effect    = "Allow"
    actions   = ["codeconnections:UseConnection"]
    resources = [var.dialer_github_connection_arn]
  }

  statement {
    sid    = "ReadPackageArtifactBucketMetadata"
    effect = "Allow"
    actions = [
      "s3:GetBucketLocation",
      "s3:GetBucketVersioning",
    ]
    resources = [aws_s3_bucket.maintenance.arn]
  }

  statement {
    sid       = "ListPackageArtifactsAndEvidence"
    effect    = "Allow"
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.maintenance.arn]

    condition {
      test     = "StringLike"
      variable = "s3:prefix"
      values = [
        "${local.dialer_pipeline_artifact_prefix}/*",
        "${local.dialer_evidence_prefix}/*",
      ]
    }
  }

  statement {
    sid    = "ReadWritePackageArtifactsAndEvidence"
    effect = "Allow"
    actions = [
      "s3:GetObject",
      "s3:GetObjectVersion",
      "s3:PutObject",
    ]
    resources = [
      "${aws_s3_bucket.maintenance.arn}/${local.dialer_pipeline_artifact_prefix}/*",
      "${aws_s3_bucket.maintenance.arn}/${local.dialer_evidence_prefix}/*",
    ]
  }
}

resource "aws_iam_role_policy" "dialer_package" {
  name   = "verify-dialer-package"
  role   = aws_iam_role.dialer_package.id
  policy = data.aws_iam_policy_document.dialer_package.json
}

resource "aws_iam_role" "dialer_deploy" {
  name               = "${local.name_prefix}-dialer-deploy"
  description        = "Installs only verified Corgi Dialer tarballs into production Twenty"
  assume_role_policy = data.aws_iam_policy_document.codebuild_assume_role.json
}

data "aws_iam_policy_document" "dialer_deploy" {
  statement {
    sid    = "WriteDialerDeployLogs"
    effect = "Allow"
    actions = [
      "logs:CreateLogStream",
      "logs:PutLogEvents",
    ]
    resources = ["${aws_cloudwatch_log_group.dialer_deploy.arn}:*"]
  }

  statement {
    sid    = "ReadVerifiedArtifactBucketMetadata"
    effect = "Allow"
    actions = [
      "s3:GetBucketLocation",
      "s3:GetBucketVersioning",
    ]
    resources = [aws_s3_bucket.maintenance.arn]
  }

  statement {
    sid       = "ListDialerRegistryUploadCheckpoints"
    effect    = "Allow"
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.maintenance.arn]

    condition {
      test     = "StringLike"
      variable = "s3:prefix"
      values   = ["${local.dialer_evidence_prefix}/*/*/registry-upload/${local.dialer_application_universal_identifier}/*.json"]
    }
  }

  statement {
    sid    = "ReadVerifiedDialerArtifacts"
    effect = "Allow"
    actions = [
      "s3:GetObject",
      "s3:GetObjectVersion",
    ]
    resources = [
      "${aws_s3_bucket.maintenance.arn}/${local.dialer_pipeline_artifact_prefix}/*",
      "${aws_s3_bucket.maintenance.arn}/${local.dialer_evidence_prefix}/*",
    ]
  }

  statement {
    sid     = "WriteDialerRegistryUploadCheckpoint"
    effect  = "Allow"
    actions = ["s3:PutObject"]
    resources = [
      "${aws_s3_bucket.maintenance.arn}/${local.dialer_evidence_prefix}/*/*/registry-upload/${local.dialer_application_universal_identifier}/*.json",
    ]
  }

  statement {
    sid    = "ReadOnlyDialerDeploymentCredential"
    effect = "Allow"
    actions = [
      "secretsmanager:DescribeSecret",
      "secretsmanager:GetSecretValue",
    ]
    resources = [aws_secretsmanager_secret.dialer_deploy.arn]
  }

  statement {
    sid       = "EmitDialerReleaseMetric"
    effect    = "Allow"
    actions   = ["cloudwatch:PutMetricData"]
    resources = ["*"]

    condition {
      test     = "StringEquals"
      variable = "cloudwatch:namespace"
      values   = ["CorgiCRM/DialerRelease"]
    }
  }
}

resource "aws_iam_role_policy" "dialer_deploy" {
  name   = "deploy-verified-dialer-package"
  role   = aws_iam_role.dialer_deploy.id
  policy = data.aws_iam_policy_document.dialer_deploy.json
}

resource "aws_iam_role" "dialer_pipeline" {
  name               = "${local.name_prefix}-dialer-pipeline"
  description        = "Orchestrates immutable Corgi Dialer package verification and deployment"
  assume_role_policy = data.aws_iam_policy_document.codepipeline_assume_role.json
}

data "aws_iam_policy_document" "dialer_pipeline" {
  statement {
    sid       = "ReadDialerReleaseSource"
    effect    = "Allow"
    actions   = ["codeconnections:UseConnection"]
    resources = [var.dialer_github_connection_arn]
  }

  statement {
    sid    = "ReadDialerArtifactBucketMetadata"
    effect = "Allow"
    actions = [
      "s3:GetBucketAcl",
      "s3:GetBucketLocation",
      "s3:GetBucketVersioning",
    ]
    resources = [aws_s3_bucket.maintenance.arn]
  }

  statement {
    sid       = "ListDialerPipelineArtifacts"
    effect    = "Allow"
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.maintenance.arn]

    condition {
      test     = "StringLike"
      variable = "s3:prefix"
      values   = ["${local.dialer_pipeline_artifact_prefix}/*"]
    }
  }

  statement {
    sid    = "ManageDialerPipelineArtifacts"
    effect = "Allow"
    actions = [
      "s3:GetObject",
      "s3:GetObjectVersion",
      "s3:PutObject",
    ]
    resources = ["${aws_s3_bucket.maintenance.arn}/${local.dialer_pipeline_artifact_prefix}/*"]
  }

  statement {
    sid    = "RunOnlyDialerBuilds"
    effect = "Allow"
    actions = [
      "codebuild:BatchGetBuilds",
      "codebuild:StartBuild",
    ]
    resources = [
      aws_codebuild_project.dialer_package.arn,
      aws_codebuild_project.dialer_deploy.arn,
    ]
  }
}

resource "aws_iam_role_policy" "dialer_pipeline" {
  name   = "run-dialer-release"
  role   = aws_iam_role.dialer_pipeline.id
  policy = data.aws_iam_policy_document.dialer_pipeline.json
}
