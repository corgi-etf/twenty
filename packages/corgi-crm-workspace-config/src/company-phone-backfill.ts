import { createHash } from 'node:crypto';

import { parsePhoneNumberFromString } from 'libphonenumber-js';

export const APPLY_COMPANY_PHONE_BACKFILL_CONFIRMATION =
  'APPLY_COMPANY_PHONE_BACKFILL';

export type NativePhone = {
  number: string;
  countryCode: string;
  callingCode: string;
};

export type NativePhones = {
  primaryPhoneNumber: string;
  primaryPhoneCountryCode: string;
  primaryPhoneCallingCode: string;
  additionalPhones: NativePhone[];
};

export type CompanyPhoneRecord = {
  id: string;
  updatedAt: string;
  firmPhone?: string | null;
  phones?: NativePhones | null;
};

export type CompanyPhoneBackfillMutation = {
  id: string;
  expectedUpdatedAt: string;
  data: { phones: NativePhones };
};

export type InvalidCompanyPhone = {
  id: string;
  firmPhone: string;
  reason: 'invalid_phone' | 'extension_not_supported';
};

export type CompanyPhoneBackfillPlan = {
  mutations: CompanyPhoneBackfillMutation[];
  invalid: InvalidCompanyPhone[];
  summary: {
    total: number;
    eligible: number;
    invalid: number;
    alreadyPopulated: number;
    emptyLegacy: number;
  };
  auditHash: string;
};

export type CompanyPhoneBackfillApi = {
  listCompanies(): Promise<CompanyPhoneRecord[]>;
  conditionalPatchCompany(
    id: string,
    expectedUpdatedAt: string,
    data: { phones: NativePhones },
  ): Promise<void>;
};

export type CompanyPhoneBackfillOptions = {
  origin: string;
  expectedOrigin: string;
  dryRun: boolean;
  expectedCompanyCount: number;
  confirmation?: string;
  reviewedAuditHash?: string;
  onMutationApplied?: (mutation: CompanyPhoneBackfillMutation) => Promise<void>;
};

export type CompanyPhoneBackfillResult = {
  mode: 'preview' | 'apply';
  appliedCount: number;
  plan: CompanyPhoneBackfillPlan;
};

const stableStringify = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`)
      .join(',')}}`;
  }

  return JSON.stringify(value);
};

export const companyPhoneBackfillAuditHash = (
  plan: Pick<CompanyPhoneBackfillPlan, 'mutations' | 'invalid' | 'summary'>,
): string =>
  createHash('sha256')
    .update(
      stableStringify({
        schemaVersion: 1,
        mutations: plan.mutations,
        invalid: plan.invalid,
        summary: plan.summary,
      }),
      'utf8',
    )
    .digest('hex');

const nativePhonesArePopulated = (
  phones: CompanyPhoneRecord['phones'],
): boolean =>
  Boolean(phones?.primaryPhoneNumber?.trim()) ||
  (phones?.additionalPhones?.length ?? 0) > 0;

const normalizeLegacyPhone = (
  firmPhone: string,
): { phones?: NativePhones; reason?: InvalidCompanyPhone['reason'] } => {
  const parsed = parsePhoneNumberFromString(
    firmPhone,
    firmPhone.startsWith('+') ? undefined : 'US',
  );
  if (!parsed?.isValid() || !parsed.country) {
    return { reason: 'invalid_phone' };
  }
  if (parsed.ext) return { reason: 'extension_not_supported' };

  return {
    phones: {
      primaryPhoneNumber: parsed.nationalNumber,
      primaryPhoneCountryCode: parsed.country,
      primaryPhoneCallingCode: `+${parsed.countryCallingCode}`,
      additionalPhones: [],
    },
  };
};

export const buildCompanyPhoneBackfillPlan = (
  records: readonly CompanyPhoneRecord[],
): CompanyPhoneBackfillPlan => {
  const sortedRecords = [...records].sort(({ id: left }, { id: right }) =>
    left.localeCompare(right),
  );
  const mutations: CompanyPhoneBackfillMutation[] = [];
  const invalid: InvalidCompanyPhone[] = [];
  let alreadyPopulated = 0;
  let emptyLegacy = 0;
  let previousId: string | undefined;

  for (const record of sortedRecords) {
    if (!record.id || record.id === previousId) {
      throw new Error(`Duplicate or empty company identity: ${record.id}`);
    }
    previousId = record.id;
    if (!record.updatedAt || Number.isNaN(Date.parse(record.updatedAt))) {
      throw new Error(`Company ${record.id} has an invalid updatedAt`);
    }
    if (nativePhonesArePopulated(record.phones)) {
      alreadyPopulated += 1;
      continue;
    }
    const firmPhone =
      typeof record.firmPhone === 'string' ? record.firmPhone.trim() : '';
    if (!firmPhone) {
      emptyLegacy += 1;
      continue;
    }
    const normalized = normalizeLegacyPhone(firmPhone);
    if (!normalized.phones) {
      invalid.push({
        id: record.id,
        firmPhone,
        reason: normalized.reason ?? 'invalid_phone',
      });
      continue;
    }
    mutations.push({
      id: record.id,
      expectedUpdatedAt: record.updatedAt,
      data: { phones: normalized.phones },
    });
  }

  const summary = {
    total: sortedRecords.length,
    eligible: mutations.length,
    invalid: invalid.length,
    alreadyPopulated,
    emptyLegacy,
  };
  const auditHash = companyPhoneBackfillAuditHash({
    mutations,
    invalid,
    summary,
  });

  return { mutations, invalid, summary, auditHash };
};

const assertExpectedCompanyCount = (
  records: readonly CompanyPhoneRecord[],
  expectedCompanyCount: number,
): void => {
  if (
    !Number.isSafeInteger(expectedCompanyCount) ||
    expectedCompanyCount < 0 ||
    records.length !== expectedCompanyCount
  ) {
    throw new Error(
      `Company count does not match: expected ${expectedCompanyCount}, found ${records.length}`,
    );
  }
};

const assertBackfillGate = (options: CompanyPhoneBackfillOptions): void => {
  let origin = '';
  let expectedOrigin = '';
  try {
    origin = new URL(options.origin).origin;
    expectedOrigin = new URL(options.expectedOrigin).origin;
  } catch {
    throw new Error('Company phone backfill origin is invalid');
  }
  if (
    options.origin !== origin ||
    options.expectedOrigin !== expectedOrigin ||
    origin !== expectedOrigin ||
    origin !== 'https://crm.corgiinvest.com'
  ) {
    throw new Error('Company phone backfill origin is not approved');
  }
  if (
    !Number.isSafeInteger(options.expectedCompanyCount) ||
    options.expectedCompanyCount < 1
  ) {
    throw new Error('Company phone backfill expected company count is invalid');
  }
  if (!options.dryRun) {
    if (options.confirmation !== APPLY_COMPANY_PHONE_BACKFILL_CONFIRMATION) {
      throw new Error('Company phone backfill confirmation is invalid');
    }
    if (!/^[a-f0-9]{64}$/u.test(options.reviewedAuditHash ?? '')) {
      throw new Error('Company phone backfill preview audit hash is invalid');
    }
  }
};

export const runCompanyPhoneBackfill = async (
  api: CompanyPhoneBackfillApi,
  options: CompanyPhoneBackfillOptions,
): Promise<CompanyPhoneBackfillResult> => {
  assertBackfillGate(options);
  const records = await api.listCompanies();
  assertExpectedCompanyCount(records, options.expectedCompanyCount);
  const plan = buildCompanyPhoneBackfillPlan(records);

  if (options.dryRun) {
    return { mode: 'preview', appliedCount: 0, plan };
  }
  if (options.reviewedAuditHash !== plan.auditHash) {
    throw new Error('Company phone backfill preview audit hash is stale');
  }

  for (const mutation of plan.mutations) {
    await api.conditionalPatchCompany(
      mutation.id,
      mutation.expectedUpdatedAt,
      mutation.data,
    );
    await options.onMutationApplied?.(mutation);
  }

  const verificationRecords = await api.listCompanies();
  assertExpectedCompanyCount(verificationRecords, options.expectedCompanyCount);
  const verificationById = new Map(
    verificationRecords.map((record) => [record.id, record]),
  );
  for (const mutation of plan.mutations) {
    const current = verificationById.get(mutation.id);
    if (
      !current ||
      stableStringify(current.phones) !== stableStringify(mutation.data.phones)
    ) {
      throw new Error(
        `Company phone backfill did not converge: ${mutation.id}`,
      );
    }
  }

  return { mode: 'apply', appliedCount: plan.mutations.length, plan };
};
