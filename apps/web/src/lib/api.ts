import type { ApiErrorBody, ErrorCode } from '@hammerxi/shared';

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

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

const NO_REFRESH = new Set(['/api/auth/refresh', '/api/auth/login', '/api/auth/logout']);

let refreshing: Promise<boolean> | null = null;
const sessionEndedListeners = new Set<() => void>();

export const onSessionEnded = (listener: () => void) => {
  sessionEndedListeners.add(listener);
  return () => {
    sessionEndedListeners.delete(listener);
  };
};

// One refresh at a time per tab: parallel 401s wait for the same rotation instead of
// presenting the same refresh token twice
function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const response = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (response.ok) return true;
      // Another tab is rotating right now; its new cookie lands in a moment
      if (response.status === 409) {
        await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
        continue;
      }
      return false;
    }
    return false;
  })()
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

async function send(method: Method, path: string, body?: unknown): Promise<Response> {
  return fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export async function api<T = void>(method: Method, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await send(method, path, body);
    if (response.status === 401 && !NO_REFRESH.has(path)) {
      if (await refreshSession()) {
        response = await send(method, path, body);
      } else if (path !== '/api/me') {
        // The initial identity check simply finds no session; anything else means it just ended
        sessionEndedListeners.forEach((listener) => listener());
      }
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
