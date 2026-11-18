import { DeviceFlowError } from './github-auth';

/** What the server returns when sign-in starts: only what the user needs to see. */
export interface ServerDeviceCode {
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}

async function post<T>(path: string): Promise<T & { detail?: string }> {
  let res: Response;
  try {
    res = await fetch(path, { method: 'POST', credentials: 'same-origin' });
  } catch (e) {
    throw new DeviceFlowError(`Cannot reach the server (${(e as Error).message})`, 'network');
  }
  const body = (await res.json().catch(() => null)) as (T & { detail?: string }) | null;
  if (!body) throw new DeviceFlowError(`Sign-in request failed: ${res.status}`, 'http');
  return body;
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new DeviceFlowError('Sign-in cancelled', 'cancelled'));
    });
  });

/**
 * "Sign in with GitHub" through the server (USE_BACKEND): the server talks to GitHub, keeps the
 * device code and the token, and sets an HTTP-only session cookie. The browser never sees a token.
 */
export const serverAuth = {
  async start(): Promise<ServerDeviceCode> {
    const r = await post<ServerDeviceCode>('/api/auth/device');
    if (!r.user_code) throw new DeviceFlowError(r.detail ?? 'Could not start sign-in', 'http');
    return r;
  },

  /** Polls the server until GitHub approves (session cookie set), denies, or the code expires. */
  async poll(intervalS: number, expiresInS: number, signal: AbortSignal): Promise<void> {
    let interval = intervalS;
    const deadline = Date.now() + expiresInS * 1000;
    while (Date.now() < deadline) {
      await sleep(interval * 1000, signal);
      const r = await post<{ status: string; interval?: number; code?: string; message?: string }>(
        '/api/auth/poll',
      );
      if (r.status === 'done') return;
      if (r.status === 'pending') {
        if (r.interval) interval = r.interval;
        continue;
      }
      throw new DeviceFlowError(r.message ?? r.detail ?? 'Sign-in failed', r.code ?? 'unknown');
    }
    throw new DeviceFlowError(
      'The code expired before it was approved. Start again.',
      'expired_token',
    );
  },

  signOut(): Promise<unknown> {
    return fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(
      () => null,
    );
  },
};
