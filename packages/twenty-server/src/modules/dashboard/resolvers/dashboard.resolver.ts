import { UseFilters, UseGuards, UsePipes } from '@nestjs/common';
import { Args, Mutation, Query } from '@nestjs/graphql';

import { PermissionFlagType } from 'twenty-shared/constants';

import { MetadataResolver } from 'src/engine/api/graphql/graphql-config/decorators/metadata-resolver.decorator';
import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';
import { getWorkspaceAuthContext } from 'src/engine/core-modules/auth/storage/workspace-auth-context.storage';
import { ResolverValidationPipe } from 'src/engine/core-modules/graphql/pipes/resolver-validation.pipe';
import { NoPermissionGuard } from 'src/engine/guards/no-permission.guard';
import { NoImpersonationGuard } from 'src/engine/guards/no-impersonation.guard';
import { SettingsPermissionGuard } from 'src/engine/guards/settings-permission.guard';
import { UserAuthGuard } from 'src/engine/guards/user-auth.guard';
import { WorkspaceAuthGuard } from 'src/engine/guards/workspace-auth.guard';
import { PageLayoutGraphqlApiExceptionFilter } from 'src/engine/metadata-modules/page-layout/utils/page-layout-graphql-api-exception.filter';
import { DuplicatedDashboardDTO } from 'src/modules/dashboard/dtos/duplicated-dashboard.dto';
import { DefaultDashboardDTO } from 'src/modules/dashboard/dtos/default-dashboard.dto';
import { DashboardDefaultService } from 'src/modules/dashboard/services/dashboard-default.service';
import { DashboardDuplicationService } from 'src/modules/dashboard/services/dashboard-duplication.service';
import { DashboardGraphqlApiExceptionFilter } from 'src/modules/dashboard/utils/dashboard-graphql-api-exception.filter';

@MetadataResolver()
@UseFilters(
  DashboardGraphqlApiExceptionFilter,
  PageLayoutGraphqlApiExceptionFilter,
)
@UseGuards(WorkspaceAuthGuard)
@UsePipes(ResolverValidationPipe)
export class DashboardResolver {
  constructor(
    private readonly dashboardDefaultService: DashboardDefaultService,
    private readonly dashboardDuplicationService: DashboardDuplicationService,
  ) {}

  @Query(() => DefaultDashboardDTO, { nullable: true })
  @UseGuards(UserAuthGuard, NoPermissionGuard)
  async defaultDashboard(): Promise<DefaultDashboardDTO | null> {
    return this.dashboardDefaultService.getDefaultDashboard(
      getWorkspaceAuthContext(),
    );
  }

  @Mutation(() => DefaultDashboardDTO)
  @UseGuards(
    UserAuthGuard,
    NoImpersonationGuard,
    SettingsPermissionGuard(PermissionFlagType.WORKSPACE),
  )
  async setDefaultDashboard(
    @Args('id', { type: () => UUIDScalarType }) id: string,
  ): Promise<DefaultDashboardDTO> {
    return this.dashboardDefaultService.setDefaultDashboard(
      id,
      getWorkspaceAuthContext(),
    );
  }

  @Mutation(() => DuplicatedDashboardDTO)
  @UseGuards(NoPermissionGuard)
  async duplicateDashboard(
    @Args('id', { type: () => UUIDScalarType }) id: string,
  ): Promise<DuplicatedDashboardDTO> {
    const authContext = getWorkspaceAuthContext();

    return this.dashboardDuplicationService.duplicateDashboard(id, authContext);
  }
}
