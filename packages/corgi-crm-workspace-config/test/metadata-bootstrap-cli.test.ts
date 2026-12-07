import assert from 'node:assert/strict';
import { test } from 'node:test';

import { assertWorkspaceMetadataBootstrapTarget } from '../src/metadata-bootstrap-cli.ts';

const workspaceId = '11111111-1111-4111-8111-111111111111';

test('pins API-key metadata bootstrap to the operator-supplied workspace', () => {
  assert.doesNotThrow(() =>
    assertWorkspaceMetadataBootstrapTarget({
      expectedWorkspaceId: workspaceId,
      authenticatedWorkspaceId: workspaceId,
    }),
  );
  assert.throws(
    () =>
      assertWorkspaceMetadataBootstrapTarget({
        expectedWorkspaceId: '22222222-2222-4222-8222-222222222222',
        authenticatedWorkspaceId: workspaceId,
      }),
    /workspace/i,
  );
  assert.throws(
    () =>
      assertWorkspaceMetadataBootstrapTarget({
        expectedWorkspaceId: 'not-a-uuid',
        authenticatedWorkspaceId: workspaceId,
      }),
    /workspace/i,
  );
});
