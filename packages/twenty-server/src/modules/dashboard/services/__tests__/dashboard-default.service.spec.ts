import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { KeyValuePairType } from 'src/engine/core-modules/key-value-pair/key-value-pair.entity';
import { MY_FIRST_DASHBOARD_ID } from 'src/engine/workspace-manager/standard-objects-prefill-data/utils/prefill-dashboards.util';
import { DEFAULT_DASHBOARD_KEY } from 'src/modules/dashboard/constants/default-dashboard.constant';
import { DashboardExceptionCode } from 'src/modules/dashboard/exceptions/dashboard.exception';
import { DashboardDefaultService } from 'src/modules/dashboard/services/dashboard-default.service';

const workspaceId = '11111111-1111-4111-8111-111111111111';
const selectedDashboardId = '22222222-2222-4222-8222-222222222222';
const authContext = {
  type: 'system',
  workspace: { id: workspaceId },
} as WorkspaceAuthContext;

describe('DashboardDefaultService', () => {
  const findOne = jest.fn();
  const getRepository = jest.fn(() => ({ findOne }));
  const executeInWorkspaceContext = jest.fn(
    async (operation: () => Promise<unknown>) => operation(),
  );
  const keyValuePairService = {
    get: jest.fn(),
    set: jest.fn(),
  };
  const service = new DashboardDefaultService(
    keyValuePairService as never,
    { executeInWorkspaceContext, getRepository } as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns the valid workspace-selected dashboard', async () => {
    keyValuePairService.get.mockResolvedValue([{ value: selectedDashboardId }]);
    findOne.mockResolvedValue({
      id: selectedDashboardId,
      title: 'Sales overview',
      pageLayoutId: '33333333-3333-4333-8333-333333333333',
      deletedAt: null,
    });

    await expect(service.getDefaultDashboard(authContext)).resolves.toEqual({
      id: selectedDashboardId,
      title: 'Sales overview',
      pageLayoutId: '33333333-3333-4333-8333-333333333333',
    });
    expect(keyValuePairService.get).toHaveBeenCalledWith({
      userId: null,
      workspaceId,
      type: KeyValuePairType.CONFIG_VARIABLE,
      key: DEFAULT_DASHBOARD_KEY,
    });
    expect(executeInWorkspaceContext).toHaveBeenCalledWith(
      expect.any(Function),
      authContext,
    );
  });

  it('falls back to My First Dashboard only when it is valid', async () => {
    keyValuePairService.get.mockResolvedValue([{ value: selectedDashboardId }]);
    findOne.mockImplementation(async ({ where }: { where: { id: string } }) =>
      where.id === MY_FIRST_DASHBOARD_ID
        ? {
            id: MY_FIRST_DASHBOARD_ID,
            title: 'My First Dashboard',
            pageLayoutId: '44444444-4444-4444-8444-444444444444',
            deletedAt: null,
          }
        : null,
    );

    await expect(service.getDefaultDashboard(authContext)).resolves.toEqual({
      id: MY_FIRST_DASHBOARD_ID,
      title: 'My First Dashboard',
      pageLayoutId: '44444444-4444-4444-8444-444444444444',
    });
  });

  it('returns null when neither selection nor fallback is valid', async () => {
    keyValuePairService.get.mockResolvedValue([]);
    findOne.mockResolvedValue({
      id: MY_FIRST_DASHBOARD_ID,
      title: 'My First Dashboard',
      pageLayoutId: null,
      deletedAt: null,
    });

    await expect(service.getDefaultDashboard(authContext)).resolves.toBeNull();
  });

  it('validates and stores a workspace-level dashboard selection', async () => {
    findOne.mockResolvedValue({
      id: selectedDashboardId,
      title: 'Sales overview',
      pageLayoutId: '33333333-3333-4333-8333-333333333333',
      deletedAt: null,
    });

    await expect(
      service.setDefaultDashboard(selectedDashboardId, authContext),
    ).resolves.toEqual({
      id: selectedDashboardId,
      title: 'Sales overview',
      pageLayoutId: '33333333-3333-4333-8333-333333333333',
    });
    expect(keyValuePairService.set).toHaveBeenCalledWith({
      userId: null,
      workspaceId,
      type: KeyValuePairType.CONFIG_VARIABLE,
      key: DEFAULT_DASHBOARD_KEY,
      value: selectedDashboardId,
    });
  });

  it('rejects an unreadable or missing dashboard without changing the selection', async () => {
    findOne.mockResolvedValue(null);

    await expect(
      service.setDefaultDashboard(selectedDashboardId, authContext),
    ).rejects.toMatchObject({
      code: DashboardExceptionCode.DASHBOARD_NOT_FOUND,
    });
    expect(keyValuePairService.set).not.toHaveBeenCalled();
  });
});
