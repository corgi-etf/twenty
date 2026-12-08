import type {
  DialerCallRecord,
  DialerOutreachProjection,
  DialerProjectionRepository,
  DialerWholesalerReader,
} from 'src/modules/dialer/dialer-projection.types';
import { deterministicCorgiUuid } from 'src/modules/core/deterministic-uuid';
import { formatActivityName } from 'src/modules/outreach/services/activity-name.service';

const CONNECTED_OUTCOMES = new Set([
  'CONNECTED',
  'HIGH_INTEREST',
  'LOW_INTEREST',
  'RECEPTIONIST',
]);
const NOT_INTERESTED_OUTCOMES = new Set([
  'HARD_NO',
  'DNC',
  'WRONG_NUMBER',
  'NOT_INTERESTED',
]);
const NO_RESPONSE_RESULTS = new Set([
  'NO_ANSWER',
  'BUSY',
  'FAILED',
  'REP_MISSED',
  'CANCELED',
  'DROPPED',
  'INBOUND_MISSED',
]);

export const normalizeDialerOutcome = (
  outcome: string | null | undefined,
  result: string | null | undefined,
): string => {
  if (outcome === 'VOICEMAIL' || result === 'INBOUND_VOICEMAIL') {
    return 'left_voicemail';
  }
  if (outcome && CONNECTED_OUTCOMES.has(outcome)) return 'connected';
  if (outcome && NOT_INTERESTED_OUTCOMES.has(outcome)) {
    return 'not_interested';
  }
  if (
    outcome === 'NO_ANSWER' ||
    outcome === 'BUSY' ||
    (result && NO_RESPONSE_RESULTS.has(result))
  ) {
    return 'no_response';
  }
  return 'other';
};

const optionalText = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

const recordingUrl = (record: DialerCallRecord): string | undefined => {
  const raw = optionalText(record.recording?.primaryLinkUrl);
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    return ['http:', 'https:'].includes(parsed.protocol)
      ? parsed.toString()
      : undefined;
  } catch {
    return undefined;
  }
};

const projectionFrom = ({
  record,
  wholesalerId,
  companyName,
}: {
  record: DialerCallRecord;
  wholesalerId: string;
  companyName?: string;
}): DialerOutreachProjection | null => {
  const company = record.company ?? record.person?.company ?? null;
  const companyId =
    optionalText(record.companyId) ??
    optionalText(company?.id) ??
    optionalText(record.person?.companyId);
  if (!companyId) return null;
  const occurredAt =
    optionalText(record.calledAt) ?? optionalText(record.createdAt);
  if (!occurredAt || !Number.isFinite(Date.parse(occurredAt))) {
    throw new Error('Dialer call has no valid occurred-at time');
  }
  const sourceKey = `corgi-dialer:${optionalText(record.attemptId) ?? record.id}`;
  const duration = record.durationSeconds;
  const contactId =
    optionalText(record.personId) ?? optionalText(record.person?.id);
  const normalizedRecordingUrl = recordingUrl(record);
  return {
    id: deterministicCorgiUuid('dialer-outreach-activity', sourceKey),
    name: formatActivityName({
      activityType: 'PHONE_CALL',
      companyName,
      occurredAt,
    }),
    companyId,
    ...(contactId ? { contactId } : {}),
    wholesalerId,
    activityType: 'PHONE_CALL',
    outcome: normalizeDialerOutcome(record.outcome, record.callResult),
    ...(optionalText(record.notes) ? { notes: record.notes!.trim() } : {}),
    occurredAt,
    dialerSourceKey: sourceKey,
    ...(optionalText(record.outcome)
      ? { dialerOutcome: record.outcome!.trim() }
      : {}),
    ...(optionalText(record.callResult)
      ? { callResult: record.callResult!.trim() }
      : {}),
    ...(typeof duration === 'number' &&
    Number.isFinite(duration) &&
    duration >= 0
      ? { callDurationSeconds: duration }
      : {}),
    ...(normalizedRecordingUrl ? { recordingUrl: normalizedRecordingUrl } : {}),
  };
};

const PROJECTION_FIELDS = [
  'id',
  'name',
  'companyId',
  'contactId',
  'wholesalerId',
  'activityType',
  'outcome',
  'notes',
  'occurredAt',
  'dialerSourceKey',
  'dialerOutcome',
  'callResult',
  'callDurationSeconds',
  'recordingUrl',
] as const satisfies readonly (keyof DialerOutreachProjection)[];

const sameProjection = (
  left: DialerOutreachProjection,
  right: DialerOutreachProjection,
): boolean =>
  PROJECTION_FIELDS.every(
    (field) => (left[field] ?? null) === (right[field] ?? null),
  );

export const projectDialerCall = async ({
  dialerCallId,
  repository,
  wholesalerReader,
}: {
  dialerCallId: string;
  repository: DialerProjectionRepository;
  wholesalerReader: DialerWholesalerReader;
}) => {
  const record = await repository.getDialerCall(dialerCallId);
  if (!record) return { status: 'skipped', reason: 'missing_call' } as const;
  const workspaceMemberId = optionalText(record.createdBy?.workspaceMemberId);
  if (!workspaceMemberId) {
    throw new Error(
      'Dialer call creator does not identify exactly one wholesaler',
    );
  }
  const wholesalers =
    await wholesalerReader.findByWorkspaceMemberId(workspaceMemberId);
  if (wholesalers.length !== 1 || !optionalText(wholesalers[0]?.id)) {
    throw new Error(
      'Dialer call creator does not identify exactly one wholesaler',
    );
  }
  const joinedCompany = record.company ?? record.person?.company ?? null;
  const companyId =
    optionalText(record.companyId) ??
    optionalText(joinedCompany?.id) ??
    optionalText(record.person?.companyId);
  let companyName = optionalText(joinedCompany?.name);
  if (companyId && !companyName) {
    const resolvedCompany = await repository.getCompany(companyId);
    if (resolvedCompany?.id === companyId) {
      companyName = optionalText(resolvedCompany.name);
    }
  }
  const projection = projectionFrom({
    record,
    wholesalerId: wholesalers[0]!.id,
    companyName,
  });
  if (!projection) {
    return { status: 'skipped', reason: 'missing_company' } as const;
  }
  const existing = await repository.getOutreachActivity(projection.id);
  if (existing && sameProjection(existing, projection)) {
    return {
      status: 'unchanged',
      activityId: projection.id,
    } as const;
  }
  if (existing) {
    const { id, ...update } = projection;
    const saved = await repository.updateOutreachActivity(id, update);
    if (saved.id !== id)
      throw new Error('Dialer outreach update returned another record');
    return { status: 'updated', activityId: id } as const;
  }
  const saved = await repository.createOutreachActivity(projection);
  if (saved.id !== projection.id) {
    throw new Error('Dialer outreach create returned another record');
  }
  return { status: 'created', activityId: projection.id } as const;
};
