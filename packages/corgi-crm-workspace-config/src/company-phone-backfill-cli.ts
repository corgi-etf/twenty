import { open, unlink } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

import { createCompanyPhoneBackfillApi } from './company-phone-backfill-api.ts';
import {
  companyPhoneBackfillAuditHash,
  runCompanyPhoneBackfill,
  type CompanyPhoneBackfillPlan,
} from './company-phone-backfill.ts';
import {
  connectCompanyPhoneBackfillCli,
  openDurableJournal,
  protectedArtifactPath,
  readArtifact,
  writeNewArtifact,
} from './experience-cli-runtime.ts';

const WORKSPACE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

export type CompanyPhoneBackfillManifest = {
  schemaVersion: 1;
  workspaceId: string;
  origin: 'https://crm.corgiinvest.com';
  expectedCompanyCount: number;
  plan: CompanyPhoneBackfillPlan;
};

export const createCompanyPhoneBackfillManifest = ({
  workspaceId,
  origin,
  expectedCompanyCount,
  plan,
}: {
  workspaceId: string;
  origin: string;
  expectedCompanyCount: number;
  plan: CompanyPhoneBackfillPlan;
}): CompanyPhoneBackfillManifest =>
  assertCompanyPhoneBackfillManifest({
    schemaVersion: 1,
    workspaceId,
    origin,
    expectedCompanyCount,
    plan,
  });

export const assertCompanyPhoneBackfillManifest = (
  value: unknown,
): CompanyPhoneBackfillManifest => {
  const manifest = value as CompanyPhoneBackfillManifest;
  const plan = manifest?.plan;
  const summary = plan?.summary;
  if (
    manifest?.schemaVersion !== 1 ||
    typeof manifest.workspaceId !== 'string' ||
    !WORKSPACE_ID_PATTERN.test(manifest.workspaceId)
  ) {
    throw new Error('Company phone preview workspace identity is invalid');
  }
  if (manifest.origin !== 'https://crm.corgiinvest.com') {
    throw new Error('Company phone preview origin is invalid');
  }
  if (
    !Number.isSafeInteger(manifest.expectedCompanyCount) ||
    manifest.expectedCompanyCount < 1 ||
    !summary ||
    summary.total !== manifest.expectedCompanyCount ||
    !Array.isArray(plan.mutations) ||
    !Array.isArray(plan.invalid) ||
    summary.eligible !== plan.mutations.length ||
    summary.invalid !== plan.invalid.length ||
    summary.total !==
      summary.eligible +
        summary.invalid +
        summary.alreadyPopulated +
        summary.emptyLegacy
  ) {
    throw new Error('Company phone preview company count is invalid');
  }
  if (
    typeof plan.auditHash !== 'string' ||
    !/^[a-f0-9]{64}$/u.test(plan.auditHash) ||
    companyPhoneBackfillAuditHash(plan) !== plan.auditHash
  ) {
    throw new Error('Company phone preview audit hash is invalid');
  }

  return manifest;
};

type CompanyPhoneJournalEntry =
  | {
      kind: 'company-phone-patched';
      companyId: string;
      expectedUpdatedAt: string;
      auditHash: string;
    }
  | {
      kind: 'complete';
      auditHash: string;
      appliedCount: number;
    };

export const runCompanyPhoneBackfillCli = async (): Promise<void> => {
  const { values } = parseArgs({
    options: {
      apply: { type: 'boolean' },
      help: { type: 'boolean' },
      manifest: { type: 'string' },
      'expected-company-count': { type: 'string' },
      'reviewed-audit-hash': { type: 'string' },
      confirmation: { type: 'string' },
      journal: { type: 'string' },
    },
  });
  if (values.help) {
    process.stdout.write(
      'Preview: --manifest <RUNNER_TEMP/new-preview.json> --expected-company-count <n>\nApply: --apply --manifest <reviewed-preview.json> --reviewed-audit-hash <sha256> --confirmation APPLY_COMPANY_PHONE_BACKFILL --journal <RUNNER_TEMP/new-journal.jsonl>\nRequires CORGI_CRM_API_KEY or admin CORGI_CRM_ACCESS_TOKEN plus RUNNER_TEMP. Preserves firmPhone and never overwrites populated phones.\n',
    );
    return;
  }
  if (!values.manifest) throw new Error('--manifest is required');
  await protectedArtifactPath(values.manifest);
  if (
    values.apply &&
    (!values['reviewed-audit-hash'] || !values.confirmation || !values.journal)
  ) {
    throw new Error(
      'Apply requires reviewed audit hash, confirmation, and journal',
    );
  }

  const connection = await connectCompanyPhoneBackfillCli();
  const api = createCompanyPhoneBackfillApi({
    request: connection.request,
    origin: connection.origin,
    requestGate: connection.requestGate,
  });

  if (!values.apply) {
    const expectedCompanyCount = Number(values['expected-company-count']);
    const result = await runCompanyPhoneBackfill(api, {
      origin: connection.origin,
      expectedOrigin: 'https://crm.corgiinvest.com',
      dryRun: true,
      expectedCompanyCount,
    });
    const manifest = createCompanyPhoneBackfillManifest({
      workspaceId: connection.workspaceId,
      origin: connection.origin,
      expectedCompanyCount,
      plan: result.plan,
    });
    await writeNewArtifact(values.manifest, manifest);
    process.stdout.write(
      `${JSON.stringify({
        mode: 'preview',
        manifest: values.manifest,
        auditHash: manifest.plan.auditHash,
        ...manifest.plan.summary,
      })}\n`,
    );
    return;
  }

  const manifest = assertCompanyPhoneBackfillManifest(
    await readArtifact<CompanyPhoneBackfillManifest>(values.manifest),
  );
  if (manifest.workspaceId !== connection.workspaceId) {
    throw new Error('Company phone preview belongs to another workspace');
  }
  if (values['reviewed-audit-hash'] !== manifest.plan.auditHash) {
    throw new Error(
      'Reviewed company phone audit hash does not match manifest',
    );
  }

  const journalPath = await protectedArtifactPath(values.journal!);
  const lockPath = await protectedArtifactPath(`${journalPath}.lock`);
  const lock = await open(lockPath, 'wx', 0o600);
  try {
    const journal =
      await openDurableJournal<CompanyPhoneJournalEntry>(journalPath);
    try {
      if (journal.entries.length > 0) {
        throw new Error(
          'Existing phone backfill journal requires a fresh preview and journal',
        );
      }
      const result = await runCompanyPhoneBackfill(api, {
        origin: connection.origin,
        expectedOrigin: manifest.origin,
        dryRun: false,
        expectedCompanyCount: manifest.expectedCompanyCount,
        confirmation: values.confirmation,
        reviewedAuditHash: values['reviewed-audit-hash'],
        onMutationApplied: async ({ id, expectedUpdatedAt }) => {
          await journal.append({
            kind: 'company-phone-patched',
            companyId: id,
            expectedUpdatedAt,
            auditHash: manifest.plan.auditHash,
          });
        },
      });
      await journal.append({
        kind: 'complete',
        auditHash: manifest.plan.auditHash,
        appliedCount: result.appliedCount,
      });
      process.stdout.write(
        `${JSON.stringify({
          mode: 'applied',
          auditHash: manifest.plan.auditHash,
          appliedCount: result.appliedCount,
          invalid: result.plan.summary.invalid,
          journal: journalPath,
        })}\n`,
      );
    } finally {
      await journal.close();
    }
  } finally {
    await lock.close();
    await unlink(lockPath);
  }
};

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  runCompanyPhoneBackfillCli().catch((error: unknown) => {
    process.stderr.write(
      `${error instanceof Error ? error.message : 'Company phone backfill failed'}\n`,
    );
    process.exitCode = 1;
  });
}
