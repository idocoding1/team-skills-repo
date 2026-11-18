import { DeviceFlowError, pollDeviceFlow, refreshUserToken, startDeviceFlow } from './github-auth';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('GitHub device flow', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const code = {
    device_code: 'dc',
    user_code: 'WDJB-MJHT',
    verification_uri: 'https://github.com/login/device',
    expires_in: 900,
    interval: 5,
  };

  it('requests a device code from the proxied endpoint', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(code));
    expect(await startDeviceFlow('Iv23abc')).toEqual(code);
    expect(fetch.mock.calls[0][0]).toBe('/login/device/code');
    expect(String((fetch.mock.calls[0][1] as RequestInit).body)).toBe('client_id=Iv23abc');
  });

  it('explains a disabled device flow', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json({
        error: 'device_flow_disabled',
        error_description: 'Device Flow must be explicitly enabled for this App',
      }),
    );
    await expect(startDeviceFlow('Iv23abc')).rejects.toThrow(/Enable Device Flow/);
  });

  it('polls through pending and slow_down, then returns expiring tokens', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json({ error: 'authorization_pending' }))
      .mockResolvedValueOnce(json({ error: 'slow_down', interval: 10 }))
      .mockResolvedValueOnce(
        json({ access_token: 'ghu_x', refresh_token: 'ghr_y', expires_in: 28800 }),
      );
    const p = pollDeviceFlow('Iv23abc', code, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(5000 + 5000 + 10000);
    const t = await p;
    expect(t.token).toBe('ghu_x');
    expect(t.refreshToken).toBe('ghr_y');
    expect(t.expiresAt).toBeGreaterThan(Date.now());
  });

  it('stops when the user denies access', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json({ error: 'access_denied', error_description: 'denied' }),
    );
    const p = pollDeviceFlow('Iv23abc', code, new AbortController().signal);
    const caught = p.catch((e: DeviceFlowError) => e);
    await vi.advanceTimersByTimeAsync(5000);
    expect(((await caught) as DeviceFlowError).code).toBe('access_denied');
  });

  it('refreshes without a client secret', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        json({ access_token: 'ghu_new', refresh_token: 'ghr_new', expires_in: 28800 }),
      );
    expect((await refreshUserToken('Iv23abc', 'ghr_old')).token).toBe('ghu_new');
    const body = String((fetch.mock.calls[0][1] as RequestInit).body);
    expect(body).toContain('grant_type=refresh_token');
    expect(body).not.toContain('secret');
  });
});
