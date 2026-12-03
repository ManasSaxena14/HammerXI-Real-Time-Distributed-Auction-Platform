import type { ApiErrorBody, ErrorCode } from '@hammerxi/shared';
import { getApiToken } from './neon';

export class ApiError extends Error {
  override name = 'ApiError';

  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

const sessionEndedListeners = new Set<() => void>();

export const onSessionEnded = (listener: () => void) => {
  sessionEndedListeners.add(listener);
  return () => {
    sessionEndedListeners.delete(listener);
  };
};

async function send(method: Method, path: string, body: unknown, token: string | null) {
  return fetch(path, {
    method,
    headers: {
      ...(token && { authorization: `Bearer ${token}` }),
      ...(body !== undefined && { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export async function api<T = void>(method: Method, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    const token = await getApiToken();
    response = await send(method, path, body, token);
    // A token can expire between the SDK's check and our request: fetch a fresh one once
    if (response.status === 401 && token) {
      const fresh = await getApiToken({ fresh: true });
      if (fresh) response = await send(method, path, body, fresh);
      else sessionEndedListeners.forEach((listener) => listener());
    }
  } catch {
    throw new ApiError(0, 'internal_error', 'Cannot reach HammerXI. Check your connection.');
  }

  if (response.status === 204 || response.status === 202) return undefined as T;
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (payload as Partial<ApiErrorBody> | null)?.error;
    throw new ApiError(
      response.status,
      error?.code ?? 'internal_error',
      error?.message ?? 'Something went wrong. Please try again.',
      error?.fields,
    );
  }
  return payload as T;
}

// Downloads a file the API generates, such as a report, under the name the server gives it
export async function download(path: string): Promise<void> {
  const response = await send('GET', path, undefined, await getApiToken());
  if (!response.ok)
    throw new ApiError(response.status, 'internal_error', 'Could not download the file');
  const name =
    /filename="([^"]+)"/.exec(response.headers.get('content-disposition') ?? '')?.[1] ?? 'download';
  const url = URL.createObjectURL(await response.blob());
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
