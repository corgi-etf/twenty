import {
  type CanActivate,
  type ExecutionContext,
  type Type,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { GqlExecutionContext } from '@nestjs/graphql';

import { PermissionFlagType } from 'twenty-shared/constants';
import { WorkspaceActivationStatus } from 'twenty-shared/workspace';

import { NoPermissionGuard } from 'src/engine/guards/no-permission.guard';
import { WorkspaceAuthGuard } from 'src/engine/guards/workspace-auth.guard';
import { PermissionsException } from 'src/engine/metadata-modules/permissions/permissions.exception';
import { type PermissionsService } from 'src/engine/metadata-modules/permissions/permissions.service';
import { DashboardResolver } from 'src/modules/dashboard/resolvers/dashboard.resolver';

type SettingsGuardConstructor = new (
  permissionsService: PermissionsService,
) => CanActivate;

const getMethodGuards = (
  methodName: 'defaultDashboard' | 'setDefaultDashboard',
): Type<CanActivate>[] =>
  Reflect.getMetadata(
    GUARDS_METADATA,
    DashboardResolver.prototype[methodName],
  ) ?? [];

describe('DashboardResolver permissions', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('allows an authenticated workspace member to read the default dashboard', () => {
    const resolverGuards =
      (Reflect.getMetadata(
        GUARDS_METADATA,
        DashboardResolver,
      ) as Type<CanActivate>[]) ?? [];
    const readGuards = getMethodGuards('defaultDashboard');

    expect(resolverGuards).toContain(WorkspaceAuthGuard);
    expect(readGuards).toEqual([NoPermissionGuard]);
    expect(new NoPermissionGuard().canActivate({} as ExecutionContext)).toBe(
      true,
    );
  });

  it('keeps setting the default dashboard restricted to WORKSPACE permission', async () => {
    const [MutationGuard] = getMethodGuards(
      'setDefaultDashboard',
    ) as unknown as [SettingsGuardConstructor];
    const userHasWorkspaceSettingPermission = jest
      .fn()
      .mockResolvedValue(false);
    const permissionsService = {
      userHasWorkspaceSettingPermission,
    } as unknown as PermissionsService;
    const mutationGuard = new MutationGuard(permissionsService);
    const executionContext = {} as ExecutionContext;

    jest.spyOn(GqlExecutionContext, 'create').mockReturnValue({
      getContext: () => ({
        req: {
          workspace: {
            id: 'workspace-id',
            activationStatus: WorkspaceActivationStatus.ACTIVE,
          },
          userWorkspaceId: 'user-workspace-id',
          apiKey: null,
          application: null,
        },
      }),
    } as unknown as GqlExecutionContext);

    await expect(mutationGuard.canActivate(executionContext)).rejects.toThrow(
      PermissionsException,
    );
    expect(userHasWorkspaceSettingPermission).toHaveBeenCalledWith({
      userWorkspaceId: 'user-workspace-id',
      setting: PermissionFlagType.WORKSPACE,
      workspaceId: 'workspace-id',
      apiKeyId: undefined,
      applicationId: undefined,
    });
  });
});
