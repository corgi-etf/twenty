import { describe, expect, it, vi } from 'vitest';

import { handleCompanyOutreachSummary } from 'src/modules/outreach/company-outreach-summary.logic-function';

const WORKSPACE_ID = '00000001-0000-4000-8000-000000000000';
const MEMBER_ID = '00000002-0000-4000-8000-000000000000';
const COMPANY_ID = '00000003-0000-4000-8000-000000000000';

const context = { workspaceId: WORKSPACE_ID, workspaceMemberId: MEMBER_ID };

describe('handleCompanyOutreachSummary', () => {
  it('returns the workspace-fenced batch summary', async () => {
    const summarize = vi.fn().mockResolvedValue([{ companyId: COMPANY_ID }]);
    const response = await handleCompanyOutreachSummary(
      { body: { companyIds: [COMPANY_ID] } },
      context as never,
      { expectedWorkspaceId: WORKSPACE_ID, summarize },
    );

    expect(response).toMatchObject({ status: 200 });
    expect(response.body).toEqual({ items: [{ companyId: COMPANY_ID }] });
    expect(summarize).toHaveBeenCalledWith([COMPANY_ID]);
  });

  it.each([
    ['foreign workspace', { ...context, workspaceId: crypto.randomUUID() }, { companyIds: [COMPANY_ID] }],
    ['missing member', { workspaceId: WORKSPACE_ID }, { companyIds: [COMPANY_ID] }],
    ['empty batch', context, { companyIds: [] }],
    ['duplicate id', context, { companyIds: [COMPANY_ID, COMPANY_ID] }],
    ['too many ids', context, { companyIds: Array.from({ length: 101 }, () => crypto.randomUUID()) }],
    ['unknown key', context, { companyIds: [COMPANY_ID], notes: true }],
  ])('denies %s before reading CRM data', async (_name, caller, body) => {
    const summarize = vi.fn();
    const response = await handleCompanyOutreachSummary(
      { body },
      caller as never,
      { expectedWorkspaceId: WORKSPACE_ID, summarize },
    );

    expect(response).toMatchObject({ status: 403 });
    expect(summarize).not.toHaveBeenCalled();
  });

  it('returns a generic temporary failure without leaking repository details', async () => {
    const response = await handleCompanyOutreachSummary(
      { body: { companyIds: [COMPANY_ID] } },
      context as never,
      {
        expectedWorkspaceId: WORKSPACE_ID,
        summarize: vi.fn().mockRejectedValue(new Error('private field value')),
      },
    );

    expect(response).toMatchObject({ status: 503 });
    expect(JSON.stringify(response.body)).toBe(
      JSON.stringify({ status: 'temporarily_unavailable' }),
    );
  });
});
