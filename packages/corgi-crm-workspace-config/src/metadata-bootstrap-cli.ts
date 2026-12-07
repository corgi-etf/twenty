import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

import {
  BOOTSTRAP_WORKSPACE_METADATA_CONFIRMATION,
  runWorkspaceMetadataBootstrap,
} from './execution.ts';
import { connectApiKeyCompatibleWorkspaceCli } from './experience-cli-runtime.ts';
import { createTwentyWorkspaceMetadataBootstrapApi } from './twenty-api.ts';

const WORKSPACE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

export const assertWorkspaceMetadataBootstrapTarget = ({
  expectedWorkspaceId,
  authenticatedWorkspaceId,
}: {
  expectedWorkspaceId: string;
  authenticatedWorkspaceId: string;
}): void => {
  if (
    !WORKSPACE_ID_PATTERN.test(expectedWorkspaceId) ||
    expectedWorkspaceId !== authenticatedWorkspaceId
  ) {
    throw new Error(
      'Workspace metadata bootstrap authenticated workspace does not match the expected workspace',
    );
  }
};

export const runMetadataBootstrapCli = async (): Promise<void> => {
  const { values } = parseArgs({
    options: {
      help: { type: 'boolean' },
      'expected-workspace-id': { type: 'string' },
      confirmation: { type: 'string' },
    },
  });
  if (values.help) {
    process.stdout.write(
      'Run: --expected-workspace-id <uuid> --confirmation BOOTSTRAP_TERRITORY_CRM_METADATA\nRequires CORGI_CRM_API_KEY or CORGI_CRM_ACCESS_TOKEN. Creates and verifies only the declared metadata bootstrap contract.\n',
    );
    return;
  }
  if (!values['expected-workspace-id']) {
    throw new Error('--expected-workspace-id is required');
  }
  if (values.confirmation !== BOOTSTRAP_WORKSPACE_METADATA_CONFIRMATION) {
    throw new Error('Workspace metadata bootstrap confirmation is invalid');
  }

  const connection = await connectApiKeyCompatibleWorkspaceCli();
  assertWorkspaceMetadataBootstrapTarget({
    expectedWorkspaceId: values['expected-workspace-id'],
    authenticatedWorkspaceId: connection.workspaceId,
  });
  const api = createTwentyWorkspaceMetadataBootstrapApi({
    request: connection.request,
    backendBaseUrl: connection.origin,
    frontendBaseUrl: connection.origin,
    requestGate: connection.requestGate,
  });
  const result = await runWorkspaceMetadataBootstrap(api, {
    origin: connection.origin,
    expectedOrigin: 'https://crm.corgiinvest.com',
    confirmation: values.confirmation,
  });
  process.stdout.write(
    `${JSON.stringify({
      mode: 'metadata-bootstrap',
      workspaceId: connection.workspaceId,
      ...result,
    })}\n`,
  );
};

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  runMetadataBootstrapCli().catch((error: unknown) => {
    process.stderr.write(
      `${error instanceof Error ? error.message : 'Workspace metadata bootstrap failed'}\n`,
    );
    process.exitCode = 1;
  });
}
