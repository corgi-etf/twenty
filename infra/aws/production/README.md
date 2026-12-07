# Twenty CRM production on AWS

This Terraform root owns a standalone production deployment for `https://crm.corgiinvest.com` in account `182018075072`, region `us-east-2`. Existing ETF resources are read-only and are not part of this state.

## Safety invariants

- Always use `AWS_PROFILE=etf-deployment` and verify the account before every plan or apply.
- Apply only a saved, reviewed plan. Never use `-auto-approve`.
- The first deployment is deliberately two-phase because the task definitions reference empty Secrets Manager containers.
- Do not commit state, plans, tfvars, secret values, or generated files.
- ECS services ignore `task_definition` drift because CI owns application revisions after bootstrap.
- The server service uses a stop-before-start deployment (`minimum=0`, `maximum=100`, desired count `1`) so Twenty migrations cannot run concurrently. This creates a brief maintenance window during server releases.

## Prerequisite

Apply [`../bootstrap`](../bootstrap/README.md), migrate its state, and verify the state bucket exists before initializing this root.

The GitHub `production` environment must restrict deployment branches to `main`. GitHub's environment-based OIDC subject contains the repository and environment, not the branch; the environment protection rule is the enforcement point for the main-branch restriction.

## Phase 1: infrastructure with services stopped

```bash
AWS_PROFILE=etf-deployment aws sts get-caller-identity
AWS_PROFILE=etf-deployment terraform init
AWS_PROFILE=etf-deployment terraform plan \
  -var='server_desired_count=0' \
  -var='worker_desired_count=0' \
  -out=phase-one.tfplan
AWS_PROFILE=etf-deployment terraform show phase-one.tfplan
AWS_PROFILE=etf-deployment terraform apply phase-one.tfplan
rm phase-one.tfplan
```

Two NAT gateways are the production default. If the account's EIP quota increase is still pending, set `TF_VAR_use_nat_gateways=false` before both phase-one and phase-two plans. That fallback keeps RDS and Valkey in isolated private subnets but runs ECS tasks in the dedicated VPC's public subnets with public IPs. The task security group still accepts inbound traffic only from the ALB; public IPs increase internet exposure and should be replaced with the default private-subnet/NAT design after the quota is approved.

```bash
export TF_VAR_use_nat_gateways=false
```

The plan must create only resources tagged `Project=crm`, except the existing Route 53 zone and GitHub OIDC provider, which are read-only data sources.

## Populate secret versions without printing values

The commands below stream both values directly between processes. They do not put the RDS password or encryption key in Terraform state, shell history, command arguments, or terminal output. `jq` and `openssl` must be installed.

```bash
CRM_RDS_SECRET_ARN=$(AWS_PROFILE=etf-deployment terraform output -raw database_master_secret_arn)
CRM_DATABASE_SECRET_ARN=$(AWS_PROFILE=etf-deployment terraform output -raw database_url_secret_arn)
CRM_DATABASE_HOST=$(AWS_PROFILE=etf-deployment terraform output -raw database_address)

AWS_PROFILE=etf-deployment aws secretsmanager get-secret-value \
  --secret-id "$CRM_RDS_SECRET_ARN" \
  --query SecretString \
  --output text \
| jq -jr --arg host "$CRM_DATABASE_HOST" \
  '"postgres://\(.username | @uri):\(.password | @uri)@\($host):5432/twenty"' \
| AWS_PROFILE=etf-deployment aws secretsmanager put-secret-value \
  --secret-id "$CRM_DATABASE_SECRET_ARN" \
  --secret-string file:///dev/stdin \
  >/dev/null

CRM_ENCRYPTION_SECRET_ARN=$(AWS_PROFILE=etf-deployment terraform output -raw encryption_key_secret_arn)

openssl rand -base64 48 \
| tr -d '\n' \
| AWS_PROFILE=etf-deployment aws secretsmanager put-secret-value \
  --secret-id "$CRM_ENCRYPTION_SECRET_ARN" \
  --secret-string file:///dev/stdin \
  >/dev/null
```

## Phase 2: start one server and one worker

```bash
AWS_PROFILE=etf-deployment terraform plan -out=phase-two.tfplan
AWS_PROFILE=etf-deployment terraform show phase-two.tfplan
AWS_PROFILE=etf-deployment terraform apply phase-two.tfplan
rm phase-two.tfplan
```

When using the temporary no-NAT fallback, keep `TF_VAR_use_nat_gateways=false` set for phase two and later convergence checks. After the quota is approved, unset it, review a saved plan that adds only the two CRM NAT gateways/EIPs and moves the services to private subnets, then apply during a maintenance window.

Verify convergence and health:

```bash
AWS_PROFILE=etf-deployment terraform plan
AWS_PROFILE=etf-deployment aws ecs describe-services \
  --region us-east-2 \
  --cluster crm-production \
  --services crm-production-server crm-production-worker
curl --fail --show-error --silent https://crm.corgiinvest.com/healthz >/dev/null
```

## Workspace invitation email

Platform email uses Amazon SES through the ECS task role; it does not use
long-lived SMTP credentials. The role can call only `ses:SendEmail` through the
verified `corgiinvest.com` identity, and only when the From address is
`noreply@corgiinvest.com`.

As of 2026-09-07, SES production access in `us-east-2` is granted and healthy,
and the `corgiinvest.com` sender identity is verified. `EMAIL_DRIVER`,
`EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME`, and `AWS_SES_REGION` are environment-only
configuration, so database values cannot override the deployment settings.
Before inviting prior Fetch users, verify delivery to the SES mailbox simulator
and one controlled internal recipient.

Keep every historical Fetch user as a Wholesaler record independently of
invitation status. Only active, reconciled users should receive invitations;
link the Wholesaler to a Workspace Member after acceptance.

## CI/CD contract

| Item                                     | Value                                                        |
| ---------------------------------------- | ------------------------------------------------------------ |
| Cluster                                  | `crm-production`                                             |
| ECR repository                           | `crm-production-twenty`                                      |
| Server service / task family / container | `crm-production-server` / `crm-production-server` / `server` |
| Worker service / task family / container | `crm-production-worker` / `crm-production-worker` / `worker` |
| Server log group / prefix                | `/ecs/crm-production/server` / `server`                      |
| Worker log group / prefix                | `/ecs/crm-production/worker` / `worker`                      |
| OIDC role                                | `crm-production-github-deploy`                               |

The bootstrap task definitions use the upstream Linux x86_64 release pinned as `twentycrm/twenty:v2.38.1@sha256:1f4526b05f6591461335700f8c6d45e88cbc4dc037e1ef0bef9daca62da343ea`. CI builds with Nx, pushes immutable commit-addressed images to ECR, registers new task definition revisions, and updates only these two services.

### Trusted logic-function runtime

`LOGIC_FUNCTION_TYPE=LOCAL` is intentionally pinned on both the server and
worker so reviewed, private Corgi app logic functions can run. The local driver
executes that code inside the Twenty process without a sandbox, so it must not
be used for untrusted or user-supplied code. App installation and execution
authorization remain unchanged and must not be bypassed.

`CODE_INTERPRETER_TYPE=DISABLED` is pinned separately; enabling trusted app
logic functions does not enable the AI code interpreter. A Lambda-backed logic
function driver is the planned hardening path when sandboxed isolation is
required.

### External Corgi Dialer release pipeline

`crm-production-dialer-release` packages the independently versioned
`Corgi-ETF/corgi-dialer` release mirror through AWS CodePipeline and two isolated
CodeBuild projects. The mirror is the Corgi-controlled release transport because
the deployment identity has read-only access to the private
`Corgi-Star/corgi-dialer` upstream. It does not use GitHub Actions or the CRM
application build. Package metadata and the package-owned release contract must
continue to identify `Corgi-Star/corgi-dialer` as the upstream source; release
evidence records both that upstream identity and the actual mirror repository.
The source tag is the release approval: the trusted package build accepts only
one exact stable `vMAJOR.MINOR.PATCH` tag at the source commit, requires the
package version and application ID to match, launches a pinned compatible local
Twenty server for integration tests, and archives checksummed evidence in the
versioned maintenance bucket. The deploy build receives only that `.release`
artifact, revalidates it against the append-only evidence, and installs the exact
version without running package lifecycle scripts.

CodePipeline stores transient stage artifacts under the first 20 characters of
the pipeline name (`crm-production-diale`). IAM derives that prefix from the
same pipeline-name local; the separate `dialer-releases/` evidence prefix is not
truncated.

Upstream changes are never deployed from a moving branch. They are reviewed and
merged into the release mirror, assigned a new package version, and published
with a new annotated semantic-version tag. That tag is the only automatic AWS
trigger. This preserves independent package updates without granting production
deployment authority to an upstream branch push.

The initial Terraform defaults are intentionally inert:

- `dialer_release_auto_trigger_enabled = false` suppresses repository events;
  an operator can manually start a package-only execution after confirming the
  CodeConnection can read `Corgi-ETF/corgi-dialer`.
- `dialer_release_deploy_enabled = false` omits the deploy stage. Enable it only
  after the package-only canary and the application kill switch are verified.
- The secret resource `crm/production/corgi-dialer-deploy` is an empty container.
  Populate its first version out of band without printing or storing the API key
  in Terraform, then verify the API key is limited to application management.
- `release-compatibility.json` in the dialer repository must explicitly include
  the deployed Twenty version. The package build tests against that exact image.
- The dialer is allowlisted for global read-only record discovery so it can find
  phone-bearing custom objects; global update, soft-delete, and destroy remain
  release-blocking permissions.

Once a package-only execution is green, review a saved plan that first enables
the deploy stage while leaving automatic triggers disabled. Manually execute and
verify that exact release. Rerunning the same tag is safe only when every
generated evidence byte matches the first execution. After the registry accepts
the tarball, the deploy job writes an immutable upload checkpoint keyed by the
application ID, version, source SHA, and tarball SHA. A retry with that exact
checkpoint skips the non-idempotent registry upload and resumes install/readback;
any evidence or checkpoint mismatch fails closed. Only then enable automatic tag
triggers. A release is rolled back by publishing reviewed prior source as a
forward-fix at a higher semantic version; never move or reuse an existing tag,
overwrite evidence, or attempt a package downgrade.

CodeBuild failures raise CloudWatch alarms, and failed/canceled/stopped pipeline
executions route to the encrypted `crm-production-ops-alerts` SNS topic. No
subscription is invented by Terraform; attach an operator-owned destination in
Terraform when one is selected.

## Cost and operational notes

The main fixed costs are two NAT gateways, a Multi-AZ `db.t4g.medium`, two `cache.t4g.small` nodes, the ALB, and two continuously running 1-vCPU/2-GiB Fargate tasks. Expect roughly USD 300–450 per month before data transfer, storage growth, logs, and unusually high traffic. The Terraform budget is informational and deliberately has no email subscriber.

General service alarms and a `crm-production` dashboard are created, but general
service alarms still have no notification actions until an operator-owned
destination is selected. Dialer release alarms route to the unsubscribed
operations topic described above. RDS, Valkey, the uploads bucket, the ALB, and
the state bucket are deletion-protected; teardown requires an explicit reviewed
code change.
