/**
 * "Sign in with GitHub" through the OAuth device flow of a GitHub App. Needs only the app's
 * public Client ID: no client secret, also not for refreshing (device-flow tokens are exempt).
 *
 * github.com/login/* sends no CORS headers, so these calls go to the app's own origin and the dev
 * server proxies them to github.com (proxy.conf.json). A hosted build needs the same two rules.
 */

/** Same-origin paths that proxy.conf.json forwards to https://github.com. */
const DEVICE_CODE_URL = '/login/device/code';
const TOKEN_URL = '/login/oauth/access_token';

export interface DeviceCode {
  device_code: string;
  /** Code the user types on GitHub, e.g. WDJB-MJHT. */
  user_code: string;
  verification_uri: string;
  /** Seconds until the codes expire. */
  expires_in: number;
  /** Minimum seconds between polls. */
  interval: number;
}

export interface UserTokens {
  token: string;
  /** Only when the GitHub App issues expiring tokens (the default, 8 hours). */
  refreshToken?: string;
  /** Epoch ms when `token` expires. */
  expiresAt?: number;
}

export class DeviceFlowError extends Error {
  constructor(
    message: string,
    /** GitHub's error code: expired_token, access_denied, … */
    readonly code: string,
  ) {
    super(message);
  }
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  error?: string;
  error_description?: string;
  interval?: number;
}

async function post<T>(url: string, params: Record<string, string>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params),
    });
  } catch (e) {
    throw new DeviceFlowError(`Cannot reach GitHub sign-in (${(e as Error).message})`, 'network');
  }
  const body = (await res.json().catch(() => null)) as T | null;
  if (!res.ok || !body) {
    const hint = res.status === 404 ? ' Is the dev server running with proxy.conf.json?' : '';
    throw new DeviceFlowError(`GitHub sign-in request failed: ${res.status}.${hint}`, 'http');
  }
  return body;
}

const tokens = (r: TokenResponse): UserTokens => ({
  token: r.access_token!,
  refreshToken: r.refresh_token,
  expiresAt: r.expires_in ? Date.now() + r.expires_in * 1000 : undefined,
});

/**
 * Step 1: get the code the user enters on github.com/login/device. `base` = '' in the browser
 * (the same-origin proxy), 'https://github.com' on the server.
 */
export async function startDeviceFlow(clientId: string, base = ''): Promise<DeviceCode> {
  const r = await post<DeviceCode & { error?: string; error_description?: string }>(
    base + DEVICE_CODE_URL,
    { client_id: clientId },
  );
  if (r.error) {
    const hint =
      r.error === 'device_flow_disabled' ? ' Enable Device Flow in the GitHub App settings.' : '';
    throw new DeviceFlowError(`${r.error_description ?? r.error}.${hint}`, r.error);
  }
  return r;
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new DeviceFlowError('Sign-in cancelled', 'cancelled'));
    });
  });

/** Step 2: poll until the user approves, denies, or the code expires. */
export async function pollDeviceFlow(
  clientId: string,
  code: DeviceCode,
  signal: AbortSignal,
): Promise<UserTokens> {
  let interval = code.interval;
  const deadline = Date.now() + code.expires_in * 1000;
  while (Date.now() < deadline) {
    await sleep(interval * 1000, signal);
    const r = await post<TokenResponse>(TOKEN_URL, {
      client_id: clientId,
      device_code: code.device_code,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    });
    if (r.access_token) return tokens(r);
    if (r.error === 'authorization_pending') continue;
    if (r.error === 'slow_down') {
      interval = r.interval ?? interval + 5;
      continue;
    }
    throw new DeviceFlowError(
      r.error_description ?? r.error ?? 'Unknown sign-in error',
      r.error ?? 'unknown',
    );
  }
  throw new DeviceFlowError(
    'The code expired before it was approved. Start again.',
    'expired_token',
  );
}

/** Swaps a refresh token for a new token pair (the old refresh token stops working). */
export async function refreshUserToken(
  clientId: string,
  refreshToken: string,
  base = '',
): Promise<UserTokens> {
  const r = await post<TokenResponse>(base + TOKEN_URL, {
    client_id: clientId,
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });
  if (!r.access_token)
    throw new DeviceFlowError(
      r.error_description ?? r.error ?? 'Refresh failed',
      r.error ?? 'refresh_failed',
    );
  return tokens(r);
}

/** One poll of the token endpoint: the server polls once per request from the browser. */
export type PollResult =
  | { status: 'done'; tokens: UserTokens }
  | { status: 'pending'; interval?: number }
  | { status: 'failed'; code: string; message: string };

export async function pollDeviceOnce(
  clientId: string,
  deviceCode: string,
  base = '',
): Promise<PollResult> {
  const r = await post<TokenResponse>(base + TOKEN_URL, {
    client_id: clientId,
    device_code: deviceCode,
    grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
  });
  if (r.access_token) return { status: 'done', tokens: tokens(r) };
  if (r.error === 'authorization_pending') return { status: 'pending' };
  if (r.error === 'slow_down') return { status: 'pending', interval: r.interval };
  return {
    status: 'failed',
    code: r.error ?? 'unknown',
    message: r.error_description ?? r.error ?? 'Unknown sign-in error',
  };
}

/** The device-flow steps as one object (lets tests replace them). */
export const deviceFlow = {
  start: startDeviceFlow,
  poll: pollDeviceFlow,
  refresh: refreshUserToken,
};
