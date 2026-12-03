import { STANDARD_OBJECTS } from 'twenty-shared/metadata';

import { type WorkspaceIteratorService } from 'src/database/commands/command-runners/workspace-iterator.service';
import { AddSetDefaultDashboardCommandMenuItemCommand } from 'src/database/commands/upgrade-version-command/2-39/2-39-workspace-command-1796283039000-add-set-default-dashboard-command-menu-item.command';
import { type ApplicationService } from 'src/engine/core-modules/application/application.service';
import { type WorkspaceCacheService } from 'src/engine/workspace-cache/services/workspace-cache.service';
import { STANDARD_COMMAND_MENU_ITEMS } from 'src/engine/workspace-manager/twenty-standard-application/constants/standard-command-menu-item.constant';
import { computeTwentyStandardApplicationAllFlatEntityMaps } from 'src/engine/workspace-manager/twenty-standard-application/utils/twenty-standard-application-all-flat-entity-maps.constant';
import { type WorkspaceMigrationValidateBuildAndRunService } from 'src/engine/workspace-manager/workspace-migration/services/workspace-migration-validate-build-and-run-service';

jest.mock(
  'src/engine/workspace-manager/twenty-standard-application/utils/twenty-standard-application-all-flat-entity-maps.constant',
);

const computeStandardMapsMock = jest.mocked(
  computeTwentyStandardApplicationAllFlatEntityMaps,
);
const workspaceId = '20202020-0000-0000-0000-000000000001';
const standardApplication = {
  id: '20202020-0000-0000-0000-0000000000aa',
  universalIdentifier: '20202020-0000-0000-0000-0000000000bb',
};
const itemUniversalIdentifier =
  STANDARD_COMMAND_MENU_ITEMS.setDefaultDashboard.universalIdentifier;
const standardItem = { universalIdentifier: itemUniversalIdentifier };
const buildMaps = (universalIdentifiers: string[]) => ({
  byUniversalIdentifier: Object.fromEntries(
    universalIdentifiers.map((universalIdentifier) => [
      universalIdentifier,
      { universalIdentifier },
    ]),
  ),
});

describe('AddSetDefaultDashboardCommandMenuItemCommand', () => {
  const getOrRecompute = jest.fn();
  const validateBuildAndRunWorkspaceMigration = jest.fn();
  let command: AddSetDefaultDashboardCommandMenuItemCommand;

  beforeEach(() => {
    jest.clearAllMocks();
    validateBuildAndRunWorkspaceMigration.mockResolvedValue({
      status: 'success',
    });
    computeStandardMapsMock.mockReturnValue({
      allFlatEntityMaps: {
        flatCommandMenuItemMaps: buildMaps([itemUniversalIdentifier]),
      },
    } as unknown as ReturnType<
      typeof computeTwentyStandardApplicationAllFlatEntityMaps
    >);
    command = new AddSetDefaultDashboardCommandMenuItemCommand(
      {} as WorkspaceIteratorService,
      {
        findWorkspaceTwentyStandardAndCustomApplicationOrThrow: jest
          .fn()
          .mockResolvedValue({
            twentyStandardFlatApplication: standardApplication,
          }),
      } as unknown as ApplicationService,
      { getOrRecompute } as unknown as WorkspaceCacheService,
      {
        validateBuildAndRunWorkspaceMigration,
      } as unknown as WorkspaceMigrationValidateBuildAndRunService,
    );
  });

  const mockWorkspaceCache = ({
    dashboardExists = true,
    itemExists = false,
  } = {}) => {
    getOrRecompute.mockResolvedValue({
      flatObjectMetadataMaps: buildMaps(
        dashboardExists ? [STANDARD_OBJECTS.dashboard.universalIdentifier] : [],
      ),
      flatCommandMenuItemMaps: buildMaps(
        itemExists ? [itemUniversalIdentifier] : [],
      ),
    });
  };

  const runOnWorkspace = (dryRun = false) =>
    command.runOnWorkspace({
      workspaceId,
      options: { dryRun },
      index: 0,
      total: 1,
    });

  it('adds the command when it is missing', async () => {
    mockWorkspaceCache();

    await runOnWorkspace();

    expect(validateBuildAndRunWorkspaceMigration).toHaveBeenCalledWith({
      isSystemBuild: true,
      workspaceId,
      applicationUniversalIdentifier: standardApplication.universalIdentifier,
      allFlatEntityOperationByMetadataName: {
        commandMenuItem: {
          flatEntityToCreate: [standardItem],
          flatEntityToDelete: [],
          flatEntityToUpdate: [],
        },
      },
    });
  });

  it('is idempotent when the command already exists', async () => {
    mockWorkspaceCache({ itemExists: true });

    await runOnWorkspace();

    expect(validateBuildAndRunWorkspaceMigration).not.toHaveBeenCalled();
  });

  it('skips workspaces without dashboards', async () => {
    mockWorkspaceCache({ dashboardExists: false });

    await runOnWorkspace();

    expect(validateBuildAndRunWorkspaceMigration).not.toHaveBeenCalled();
  });

  it('does not write during a dry run', async () => {
    mockWorkspaceCache();

    await runOnWorkspace(true);

    expect(validateBuildAndRunWorkspaceMigration).not.toHaveBeenCalled();
  });
});
