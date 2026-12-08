export type DialerCallRecord = {
  id: string;
  attemptId?: string | null;
  name?: string | null;
  outcome?: string | null;
  callResult?: string | null;
  notes?: string | null;
  durationSeconds?: number | null;
  recording?: { primaryLinkUrl?: string | null } | null;
  calledAt?: string | null;
  companyId?: string | null;
  company?: { id: string; name?: string | null } | null;
  personId?: string | null;
  person?: {
    id: string;
    companyId?: string | null;
    company?: { id: string; name?: string | null } | null;
  } | null;
  createdAt?: string | null;
  createdBy?: { workspaceMemberId?: string | null } | null;
};

export type DialerOutreachProjection = {
  id: string;
  name: string;
  companyId: string;
  contactId?: string;
  wholesalerId: string;
  activityType: 'PHONE_CALL';
  outcome: string;
  notes?: string;
  occurredAt: string;
  dialerSourceKey: string;
  dialerOutcome?: string;
  callResult?: string;
  callDurationSeconds?: number;
  recordingUrl?: string;
};

export type DialerProjectionRepository = {
  getDialerCall(id: string): Promise<DialerCallRecord | null>;
  getCompany(
    id: string,
  ): Promise<{ id: string; name?: string | null } | null>;
  getOutreachActivity(id: string): Promise<DialerOutreachProjection | null>;
  createOutreachActivity(
    projection: DialerOutreachProjection,
  ): Promise<{ id: string }>;
  updateOutreachActivity(
    id: string,
    projection: Omit<DialerOutreachProjection, 'id'>,
  ): Promise<{ id: string }>;
};

export type DialerWholesalerReader = {
  findByWorkspaceMemberId(
    memberId: string,
  ): Promise<Array<{ id: string }>>;
};
