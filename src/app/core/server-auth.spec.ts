import { DeviceFlowError } from './github-auth';
import { serverAuth } from './server-auth';

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

describe('serverAuth', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('starts sign-in on the server and gets only the code to show', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        json({
          user_code: 'ABCD-1234',
          verification_uri: 'https://github.com/login/device',
          expires_in: 900,
          interval: 5,
        }),
      );
    expect((await serverAuth.start()).user_code).toBe('ABCD-1234');
    expect(fetch.mock.calls[0][0]).toBe('/api/auth/device');
  });

  it('polls until the server reports done', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json({ status: 'pending' }))
      .mockResolvedValueOnce(json({ status: 'done', login: 'tomer' }));
    const p = serverAuth.poll(5, 900, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(p).resolves.toBeUndefined();
  });

  it("passes on the server's refusal, e.g. not in team.json", async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json({ status: 'failed', code: 'not_in_team', message: 'not listed in team.json' }, 403),
    );
    const p = serverAuth
      .poll(5, 900, new AbortController().signal)
      .catch((e: DeviceFlowError) => e);
    await vi.advanceTimersByTimeAsync(5000);
    const err = (await p) as DeviceFlowError;
    expect(err.code).toBe('not_in_team');
    expect(err.message).toContain('team.json');
  });
});
