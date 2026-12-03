import { Injectable } from '@nestjs/common';

import { IsNull } from 'typeorm';
import { isDefined } from 'twenty-shared/utils';

import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { KeyValuePairType } from 'src/engine/core-modules/key-value-pair/key-value-pair.entity';
import { KeyValuePairService } from 'src/engine/core-modules/key-value-pair/key-value-pair.service';
import {
  PermissionsException,
  PermissionsExceptionCode,
  PermissionsExceptionMessage,
} from 'src/engine/metadata-modules/permissions/permissions.exception';
import { getWorkspaceContext } from 'src/engine/twenty-orm/storage/orm-workspace-context.storage';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { type WorkspaceRepository } from 'src/engine/twenty-orm/repository/workspace-repository';
import { resolveRolePermissionConfig } from 'src/engine/twenty-orm/utils/resolve-role-permission-config.util';
import { MY_FIRST_DASHBOARD_ID } from 'src/engine/workspace-manager/standard-objects-prefill-data/utils/prefill-dashboards.util';
import {
  DEFAULT_DASHBOARD_KEY,
  type DefaultDashboardKeyValueTypeMap,
} from 'src/modules/dashboard/constants/default-dashboard.constant';
import { DefaultDashboardDTO } from 'src/modules/dashboard/dtos/default-dashboard.dto';
import {
  DashboardException,
  DashboardExceptionCode,
  DashboardExceptionMessageKey,
  generateDashboardExceptionMessage,
} from 'src/modules/dashboard/exceptions/dashboard.exception';
import { DashboardWorkspaceEntity } from 'src/modules/dashboard/standard-objects/dashboard.workspace-entity';

@Injectable()
export class DashboardDefaultService {
  constructor(
    private readonly keyValuePairService: KeyValuePairService<DefaultDashboardKeyValueTypeMap>,
    private readonly workspaceOrmManager: WorkspaceOrmManager,
  ) {}

  async getDefaultDashboard(
    authContext: WorkspaceAuthContext,
  ): Promise<DefaultDashboardDTO | null> {
    const workspaceId = authContext.workspace.id;
    const keyValuePairs = await this.keyValuePairService.get({
      userId: null,
      workspaceId,
      type: KeyValuePairType.CONFIG_VARIABLE,
      key: DEFAULT_DASHBOARD_KEY,
    });
    const configuredDashboardId = (
      keyValuePairs[0] as { value?: unknown } | undefined
    )?.value;
    const candidateIds = [
      ...(typeof configuredDashboardId === 'string'
        ? [configuredDashboardId]
        : []),
      MY_FIRST_DASHBOARD_ID,
    ].filter(
      (dashboardId, index, values) => values.indexOf(dashboardId) === index,
    );

    return this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const repository = this.getDashboardRepository();

      for (const dashboardId of candidateIds) {
        const dashboard = await this.findDashboard(dashboardId, repository);

        if (dashboard?.pageLayoutId) {
          return this.toDTO(dashboard);
        }
      }

      return null;
    }, authContext);
  }

  async setDefaultDashboard(
    dashboardId: string,
    authContext: WorkspaceAuthContext,
  ): Promise<DefaultDashboardDTO> {
    const dashboard = await this.workspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const repository = this.getDashboardRepository();

        return this.findDashboard(dashboardId, repository);
      },
      authContext,
    );

    if (!dashboard) {
      throw new DashboardException(
        generateDashboardExceptionMessage(
          DashboardExceptionMessageKey.DASHBOARD_NOT_FOUND,
          dashboardId,
        ),
        DashboardExceptionCode.DASHBOARD_NOT_FOUND,
      );
    }

    if (!dashboard.pageLayoutId) {
      throw new DashboardException(
        generateDashboardExceptionMessage(
          DashboardExceptionMessageKey.PAGE_LAYOUT_NOT_FOUND,
          dashboardId,
        ),
        DashboardExceptionCode.PAGE_LAYOUT_NOT_FOUND,
      );
    }

    await this.keyValuePairService.set({
      userId: null,
      workspaceId: authContext.workspace.id,
      type: KeyValuePairType.CONFIG_VARIABLE,
      key: DEFAULT_DASHBOARD_KEY,
      value: dashboardId,
    });

    return this.toDTO(dashboard);
  }

  private findDashboard(
    dashboardId: string,
    repository: WorkspaceRepository<DashboardWorkspaceEntity>,
  ): Promise<DashboardWorkspaceEntity | null> {
    return repository.findOne({
      where: { id: dashboardId, deletedAt: IsNull() },
    });
  }

  private getDashboardRepository(): WorkspaceRepository<DashboardWorkspaceEntity> {
    const workspaceContext = getWorkspaceContext();
    const rolePermissionConfig = resolveRolePermissionConfig({
      authContext: workspaceContext.authContext,
      userWorkspaceRoleMap: workspaceContext.userWorkspaceRoleMap,
      apiKeyRoleMap: workspaceContext.apiKeyRoleMap,
    });

    if (!isDefined(rolePermissionConfig)) {
      throw new PermissionsException(
        PermissionsExceptionMessage.PERMISSION_DENIED,
        PermissionsExceptionCode.PERMISSION_DENIED,
      );
    }

    return this.workspaceOrmManager.getRepository<DashboardWorkspaceEntity>(
      'dashboard',
      rolePermissionConfig,
    );
  }

  private toDTO(dashboard: DashboardWorkspaceEntity): DefaultDashboardDTO {
    return {
      id: dashboard.id,
      title: dashboard.title,
      pageLayoutId: dashboard.pageLayoutId as string,
    };
  }
}
