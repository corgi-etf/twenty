import { open } from 'node:fs/promises';
import { constants } from 'node:fs';
import {
  assertWorkspaceConfigApiKeyTenant,
  assertWorkspaceConfigTenant,
  createWorkspaceConfigRequestGate,
  preflightWorkspaceConfigCheckpoint,
  WORKSPACE_CONFIG_APPROVED_ORIGIN,
  type WorkspaceConfigRequestContext,
} from './twenty-api.ts';

const connectCli = async ({
  allowApiKeyTenantPreflight,
}: {
  allowApiKeyTenantPreflight: boolean;
}) => {
  const origin =
    process.env.CORGI_CRM_API_URL ?? WORKSPACE_CONFIG_APPROVED_ORIGIN;
  if (origin !== WORKSPACE_CONFIG_APPROVED_ORIGIN)
    throw new Error('Unapproved CRM origin');
  const accessToken = process.env.CORGI_CRM_ACCESS_TOKEN;
  const apiKey = process.env.CORGI_CRM_API_KEY;
  const token = accessToken ?? apiKey;
  if (!token)
    throw new Error(
      'CORGI_CRM_ACCESS_TOKEN must contain an authenticated admin session token; ordinary workspace API keys cannot satisfy currentUser preflight',
    );
  const send = async (
    method: string,
    url: string,
    options: { headers: Record<string, string>; data?: unknown },
  ) => {
    if (new URL(url).origin !== origin)
      throw new Error('Cross-origin CRM request blocked');
    const response = await fetch(url, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
      headers: {
        ...options.headers,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      ...(options.data === undefined
        ? {}
        : { body: JSON.stringify(options.data) }),
    });
    return {
      ok: () => response.ok,
      status: () => response.status,
      headers: () => {
        const headers: Record<string, string> = {};
        response.headers.forEach((value, key) => {
          headers[key] = value;
        });
        return headers;
      },
      json: () => response.json(),
      dispose: async () => {
        if (!response.bodyUsed) await response.body?.cancel();
      },
    };
  };
  const request: WorkspaceConfigRequestContext = {
    get: (url, options) => send('GET', url, options),
    post: (url, options) => send('POST', url, options),
    patch: (url, options) => send('PATCH', url, options),
  };
  const requestGate = createWorkspaceConfigRequestGate();
  const { workspaceId } =
    allowApiKeyTenantPreflight && !accessToken && apiKey
      ? await assertWorkspaceConfigApiKeyTenant({
          request,
          origin,
          requestGate,
        })
      : await assertWorkspaceConfigTenant({ request, origin, requestGate });
  return { origin, request, requestGate, workspaceId };
};

export const connectExperienceCli = () =>
  connectCli({ allowApiKeyTenantPreflight: false });

export const connectApiKeyCompatibleWorkspaceCli = () =>
  connectCli({ allowApiKeyTenantPreflight: true });

export const connectCompanyPhoneBackfillCli =
  connectApiKeyCompatibleWorkspaceCli;
export const protectedArtifactPath = (path: string) =>
  preflightWorkspaceConfigCheckpoint({
    runnerTemp: process.env.RUNNER_TEMP ?? '',
    checkpointPath: path,
  });
export const writeNewArtifact = async (path: string, value: unknown) => {
  const file = await open(
    await protectedArtifactPath(path),
    constants.O_CREAT |
      constants.O_EXCL |
      constants.O_WRONLY |
      constants.O_NOFOLLOW,
    0o600,
  );
  try {
    await file.writeFile(`${JSON.stringify(value, null, 2)}\n`);
    await file.sync();
  } finally {
    await file.close();
  }
};
export const readArtifact = async <T>(path: string): Promise<T> => {
  const file = await open(
    await protectedArtifactPath(path),
    constants.O_RDONLY | constants.O_NOFOLLOW,
  );
  try {
    return JSON.parse(await file.readFile('utf8'));
  } finally {
    await file.close();
  }
};
export const openDurableJournal = async <T>(path: string) => {
  const file = await open(
    await protectedArtifactPath(path),
    constants.O_CREAT |
      constants.O_APPEND |
      constants.O_RDWR |
      constants.O_NOFOLLOW,
    0o600,
  );
  const text = await file.readFile('utf8');
  if (text && !text.endsWith('\n')) {
    await file.close();
    throw new Error('Journal has an incomplete line; review before continuing');
  }
  let entries: T[];
  try {
    entries = text.trim()
      ? text
          .trimEnd()
          .split('\n')
          .map((line) => JSON.parse(line))
      : [];
  } catch {
    await file.close();
    throw new Error('Journal is invalid; review before continuing');
  }
  return {
    entries,
    append: async (entry: T) => {
      await file.write(`${JSON.stringify(entry)}\n`);
      await file.sync();
    },
    close: () => file.close(),
  };
};
