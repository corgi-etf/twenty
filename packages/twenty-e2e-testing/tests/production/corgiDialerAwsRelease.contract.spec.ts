import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from '@playwright/test';

const repositoryRoot = join(__dirname, '..', '..', '..', '..');
const read = (path: string) =>
  readFileSync(join(repositoryRoot, path), 'utf8');

const releaseTerraform = read('infra/aws/production/dialer_release.tf');
const releaseIam = read('infra/aws/production/dialer_iam.tf');
const packageBuildspec = read(
  'infra/aws/production/buildspecs/dialer-package.yml',
);
const deployBuildspec = read(
  'infra/aws/production/buildspecs/dialer-deploy.yml',
);
const monitoring = read('infra/aws/production/monitoring.tf');
const variables = read('infra/aws/production/variables.tf');

const APP_ID = '4283439d-d91e-4af0-9c51-611f3daf9eb5';

test('sources immutable semver releases through AWS without a GitHub Actions runner', () => {
  expect(releaseTerraform).toContain('resource "aws_codepipeline" "dialer_release"');
  expect(releaseTerraform).toContain('pipeline_type  = "V2"');
  expect(releaseTerraform).toContain('execution_mode = "QUEUED"');
  expect(variables).toContain('Corgi-Star/corgi-dialer');
  expect(releaseTerraform).toContain('CodeStarSourceConnection');
  expect(releaseTerraform).toContain('CODEBUILD_CLONE_REF');
  expect(releaseTerraform).toContain('DetectChanges        = "false"');
  expect(releaseTerraform).toContain('tags {');
  expect(releaseTerraform).toContain(
    'includes = ["v[0-9]*.[0-9]*.[0-9]*"]',
  );
  expect(releaseTerraform).toContain('dialer_release_auto_trigger_enabled');
  expect(releaseTerraform).not.toContain('category         = "Approval"');
  expect(variables).toContain('variable "dialer_github_connection_arn"');
  expect(variables).toContain('variable "dialer_release_auto_trigger_enabled"');
  expect(variables).toContain('variable "dialer_release_deploy_enabled"');
});

test('separates package verification from the production-secret deployer', () => {
  expect(releaseTerraform).toContain(
    'resource "aws_codebuild_project" "dialer_package"',
  );
  expect(releaseTerraform).toContain(
    'resource "aws_codebuild_project" "dialer_deploy"',
  );
  expect(releaseTerraform).toContain(
    'resource "aws_secretsmanager_secret" "dialer_deploy"',
  );
  expect(releaseTerraform).toContain('crm/production/corgi-dialer-deploy');
  expect(releaseTerraform).toContain('type  = "SECRETS_MANAGER"');
  expect(releaseTerraform).toMatch(/privileged_mode\s+= true/);
  expect(releaseIam).toContain('data "aws_iam_policy_document" "dialer_package"');
  expect(releaseIam).toContain('data "aws_iam_policy_document" "dialer_deploy"');
  expect(releaseIam).toContain('secretsmanager:GetSecretValue');

  const packagePolicy = releaseIam.slice(
    releaseIam.indexOf('data "aws_iam_policy_document" "dialer_package"'),
    releaseIam.indexOf('data "aws_iam_policy_document" "dialer_deploy"'),
  );
  expect(packagePolicy).not.toContain('secretsmanager:GetSecretValue');
  expect(packagePolicy).not.toContain('secretsmanager:DescribeSecret');
  expect(packagePolicy).not.toContain('ecs:UpdateService');
});

test('builds and proves one exact external package before promotion', () => {
  for (const command of [
    'yarn install --immutable',
    'yarn lint',
    'yarn typecheck',
    'yarn test:unit',
    'yarn test',
    'yarn twenty dev:build --tarball',
  ]) {
    expect(packageBuildspec).toContain(command);
  }
  expect(packageBuildspec).toContain("git tag --points-at HEAD");
  expect(packageBuildspec).toContain('EXPECTED_SOURCE_SHA');
  expect(packageBuildspec).toContain('release-compatibility.json');
  expect(packageBuildspec).toContain('supportedTwentyVersions');
  expect(packageBuildspec).toContain(
    'yarn twenty docker:start "${CRM_TWENTY_VERSION}" --port 2020',
  );
  expect(packageBuildspec).toContain('http://localhost:2020/healthz');
  expect(packageBuildspec).toContain('trap cleanup_twenty EXIT');
  expect(packageBuildspec).toContain(APP_ID);
  expect(packageBuildspec).toContain('sha256sum');
  expect(packageBuildspec).toContain('yarn.lock');
  expect(releaseTerraform).toContain('dialer-releases');
  expect(packageBuildspec).toContain("--if-none-match '*'");
  expect(packageBuildspec).toContain(
    'can(Update|SoftDelete|Destroy)AllObjectRecords',
  );
  expect(packageBuildspec).toContain('GLOBAL_READ_EXCEPTION_APP_IDS');
  expect(packageBuildspec).toContain('preinstall|install|postinstall|prepare');
});

test('feeds only the verified release directory into the deploy stage', () => {
  expect(packageBuildspec).toContain('base-directory: .release');
  expect(releaseTerraform).toContain(
    'output_artifacts = ["VerifiedDialerPackage"]',
  );
  expect(releaseTerraform).toContain(
    'input_artifacts = ["VerifiedDialerPackage"]',
  );
  expect(deployBuildspec).toContain('[[ -f release.json ]]');
  expect(deployBuildspec).toContain('[[ -f checksums.sha256 ]]');
});

test('deploys the verified tarball without executing upstream package scripts', () => {
  expect(deployBuildspec).toContain('sha256sum --check');
  expect(deployBuildspec).toContain('/healthz');
  expect(deployBuildspec).toContain('uploadAppTarball');
  expect(deployBuildspec).toContain('installApplication');
  expect(deployBuildspec).toContain('$version: String!');
  expect(deployBuildspec).toContain('findOneApplication');
  expect(deployBuildspec).toContain(APP_ID);
  expect(deployBuildspec).toContain('ReleaseSucceeded');
  expect(deployBuildspec).not.toContain('yarn install');
  expect(deployBuildspec).not.toContain('npm install');
  expect(deployBuildspec).not.toContain('yarn test');
  expect(deployBuildspec).not.toContain('npm publish');
});

test('keeps release evidence append-only and routes failures without inventing a subscriber', () => {
  expect(releaseIam).toContain('local.dialer_evidence_prefix');
  expect(releaseIam).not.toContain('s3:DeleteObject');
  expect(releaseTerraform).toContain('retention_in_days = 90');
  expect(monitoring).toContain('resource "aws_sns_topic" "ops_alerts"');
  expect(monitoring).toContain(
    'resource "aws_cloudwatch_event_rule" "dialer_release_failed"',
  );
  expect(monitoring).toContain(
    'resource "aws_cloudwatch_metric_alarm" "dialer_package_failed"',
  );
  expect(monitoring).toContain(
    'resource "aws_cloudwatch_metric_alarm" "dialer_deploy_failed"',
  );
  expect(monitoring).toContain('alarm_actions');
  expect(monitoring).not.toContain('aws_sns_topic_subscription');
});
