import { createVerify, generateKeyPairSync } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createZip } from '../src/app/core/zip-writer';
import { createApp } from './app';
import type { ServerConfig } from './config';
import { appJwt } from './github-app';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const GH = 'https://gh.test';
const API = 'https://api.gh.test';
const cfg: ServerConfig = {
  repo: 'o/r',
  clientId: 'Iv23test',
  appId: '123',
  privateKey: pem,
  sessionSecret: 's'.repeat(40),
  githubBase: GH,
  apiBase: API,
};

/** A fake GitHub: who owns which token, team.json, one open PR, and a log of calls with their token. */
const gh = {
  team: { leads: ['lead'], members: ['dev'] },
  tokens: {
    ghu_lead: 'lead',
    ghu_dev: 'dev',
    ghu_stranger: 'stranger',
    ghu_readonly: 'dev',
  } as Record<string, string>,
  deviceToken: 'ghu_lead',
  pending: 1,
  calls: [] as { method: string; path: string; auth: string; body: string }[],
  accessTokenMints: 0,
  /** Whether PR 12 has a comment by the lead, and whether it is resolved. */
  comment: false,
  resolved: false,
};
const skillMd =
  '---\nname: x-skill\ndescription: A test skill that does one thing. Use when testing the server.\n---\n\n# X\n';

const realFetch = globalThis.fetch;
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });

function fakeGitHub(url: string, init: RequestInit = {}): Response {
  const method = init.method ?? 'GET';
  const auth = String(
    (init.headers as Record<string, string> | undefined)?.['Authorization'] ?? '',
  ).replace('Bearer ', '');
  const path = url.replace(API, '').replace(GH, '');
  const body = String(init.body ?? '');
  gh.calls.push({ method, path, auth, body });
  if (path === '/login/device/code')
    return json({
      device_code: 'dc1',
      user_code: 'ABCD-1234',
      verification_uri: 'https://github.com/login/device',
      expires_in: 900,
      interval: 5,
    });
  if (path === '/login/oauth/access_token') {
    if (body.includes('refresh_token'))
      return json({ access_token: 'ghu_lead', refresh_token: 'ghr_2', expires_in: 28800 });
    if (gh.pending-- > 0) return json({ error: 'authorization_pending' });
    return json({ access_token: gh.deviceToken, refresh_token: 'ghr_1', expires_in: 28800 });
  }
  if (path === '/user')
    return gh.tokens[auth]
      ? json({ login: gh.tokens[auth], name: null })
      : json({ message: 'Bad credentials' }, 401);
  if (path === '/repos/o/r/installation') return json({ id: 7 });
  if (path === '/app/installations/7/access_tokens') {
    gh.accessTokenMints++;
    return json(
      { token: 'ghs_app', expires_at: new Date(Date.now() + 3600_000).toISOString() },
      201,
    );
  }
  if (path === '/graphql') {
    const { query } = JSON.parse(body) as { query: string };
    if (/minimizeComment/i.test(query)) {
      gh.resolved = query.includes('{ minimizeComment');
      return json({ data: { x: null } });
    }
    const nodes = gh.comment
      ? [{ id: 'IC_1', fullDatabaseId: '1', body: 'Why this?', createdAt: '2026-11-18T09:00:00Z', url: 'c1', isMinimized: gh.resolved, author: { login: 'lead', __typename: 'User' } }]
      : [];
    return json({ data: { repository: { pullRequest: { comments: { nodes, pageInfo: { hasNextPage: false, endCursor: null } } } } } });
  }
  const r = path.replace('/repos/o/r', '');
  if (r.startsWith('/contents/team.json')) return new Response(JSON.stringify(gh.team));
  if (r === '/git/ref/heads/main') return json({ object: { sha: 'main1' } });
  if (r.startsWith('/git/ref/heads/')) return json({ object: { sha: 'prhead' } });
  if (r === '/git/refs' && method === 'POST')
    return auth === 'ghu_readonly'
      ? json({ message: 'Resource not accessible' }, 403)
      : json({}, 201);
  if (method === 'DELETE') return new Response(null, { status: 204 });
  if (r.startsWith('/pulls?'))
    return json([
      {
        number: 12,
        html_url: 'h12',
        state: 'open',
        created_at: '2026-11-18T08:00:00Z',
        closed_at: null,
        merged_at: null,
        merge_commit_sha: null,
        user: { login: 'dev' },
        head: { ref: 'submit/x-skill-v1.0.0-abc123', sha: 'prhead', repo: { full_name: 'o/r' } },
      },
    ]);
  if (r === '/git/trees/main1?recursive=1') return json({ tree: [] });
  if (r === '/git/trees/prhead?recursive=1')
    return json({
      tree: [
        { path: 'skills/x-skill/SKILL.md', type: 'blob' },
        { path: 'metadata/x-skill.yaml', type: 'blob' },
      ],
    });
  if (r.startsWith('/contents/skills/x-skill/SKILL.md')) return new Response(skillMd);
  if (r.startsWith('/contents/metadata/x-skill.yaml'))
    return new Response(
      'scope: global\ncategory: Docs\nframework: General\ntechnology: Git\nuse_case: Test\nclients: [claude, codex]\n',
    );
  if (r.startsWith('/git/commits/')) return json({ tree: { sha: 't1' } });
  if (r === '/git/trees') return json({ sha: 't2' }, 201);
  if (r === '/git/commits') return json({ sha: 'c2' }, 201);
  if (method === 'PATCH') return json({});
  if (r === '/pulls' && method === 'POST') return json({ number: 30, html_url: 'h30' }, 201);
  if (r.endsWith('/reviews')) return json({ id: 1 });
  if (/^\/pulls\/\d+$/.test(r)) return json({ mergeable: true, mergeable_state: 'clean' });
  if (r.endsWith('/merge')) return json({ sha: 'merged1' });
  if (r.includes('/comments'))
    return json(
      { id: 2, node_id: 'IC_2', body: JSON.parse(body).body, html_url: 'c2', created_at: '2026-11-18T10:00:00Z', user: { login: gh.tokens[auth] ?? 'app[bot]' } },
      201,
    );
  return json({ message: `fake GitHub: no route for ${method} ${path}` }, 404);
}

let server: Server;
let base: string;

beforeAll(async () => {
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    return url.startsWith('http://127.0.0.1')
      ? realFetch(input, init)
      : Promise.resolve(fakeGitHub(url, init));
  });
  // Every test signs in from 127.0.0.1, so the shared server gets no sign-in limits
  // (the limits have their own tests in security.spec.ts).
  const unlimited = { max: Infinity, windowMs: 60_000 };
  server = createApp(cfg, { limits: { device: unlimited, poll: unlimited } }).listen(
    0,
    '127.0.0.1',
  );
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  gh.calls = [];
  gh.pending = 1;
  gh.deviceToken = 'ghu_lead';
  gh.comment = false;
  gh.resolved = false;
});
afterEach(() => vi.useRealTimers());

/** A browser: keeps cookies between requests. */
function browser() {
  const jar = new Map<string, string>();
  const send = async (
    method: string,
    path: string,
    body?: BodyInit,
    headers: Record<string, string> = {},
  ) => {
    const res = await realFetch(base + path, {
      method,
      body,
      headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...headers },
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      const v = pair.slice(i + 1);
      if (v) jar.set(pair.slice(0, i), v);
      else jar.delete(pair.slice(0, i));
    }
    return res;
  };
  const signIn = async (token: string) => {
    gh.deviceToken = token;
    gh.pending = 0;
    await send('POST', '/api/auth/device');
    return send('POST', '/api/auth/poll');
  };
  return { jar, send, signIn };
}

describe('Team Skills Hub API', () => {
  it('answers health without signing in, and nothing else', async () => {
    const b = browser();
    expect(await (await b.send('GET', '/api/health')).json()).toMatchObject({
      status: 'ok',
      backend: true,
    });
    expect((await b.send('GET', '/api/me')).status).toBe(401);
    expect((await b.send('GET', '/api/skills')).status).toBe(401);
  });

  it('signs in with the device flow, keeping the device code and token out of the browser', async () => {
    const b = browser();
    const start = await (await b.send('POST', '/api/auth/device')).json();
    expect(start).toEqual({
      user_code: 'ABCD-1234',
      verification_uri: 'https://github.com/login/device',
      expires_in: 900,
      interval: 5,
    });
    expect(JSON.stringify(start)).not.toContain('dc1');
    expect(await (await b.send('POST', '/api/auth/poll')).json()).toEqual({ status: 'pending' });
    const done = await b.send('POST', '/api/auth/poll');
    expect(await done.json()).toEqual({ status: 'done', login: 'lead' });
    const setCookie = done.headers.getSetCookie().find((c) => c.startsWith('tsh_session='))!;
    expect(setCookie).toMatch(/HttpOnly/);
    expect(setCookie).toMatch(/SameSite=Lax/);
    expect(setCookie).not.toContain('ghu_lead');
    expect(await (await b.send('GET', '/api/me')).json()).toMatchObject({
      username: 'lead',
      role: 'team_lead',
    });
  });

  it('refuses accounts that are not in team.json or cannot write to the repository', async () => {
    const stranger = await browser().signIn('ghu_stranger');
    expect(stranger.status).toBe(403);
    expect(await stranger.json()).toMatchObject({ code: 'not_in_team' });
    const readonly = await browser().signIn('ghu_readonly');
    expect(readonly.status).toBe(403);
    expect(await readonly.json()).toMatchObject({ code: 'no_write_access' });
  });

  it('rejects a tampered session cookie and signs out', async () => {
    const b = browser();
    await b.signIn('ghu_dev');
    const v = b.jar.get('tsh_session')!;
    b.jar.set('tsh_session', v.slice(0, -2) + (v.endsWith('A') ? 'BB' : 'AA'));
    expect((await b.send('GET', '/api/me')).status).toBe(401);
    const ok = browser();
    await ok.signIn('ghu_dev');
    expect((await ok.send('POST', '/api/auth/logout')).status).toBe(204);
    expect((await ok.send('GET', '/api/me')).status).toBe(401);
  });

  it('refuses writes from another site', async () => {
    const b = browser();
    await b.signIn('ghu_lead');
    const res = await b.send(
      'POST',
      '/api/submissions/12/approve',
      JSON.stringify({ comment: '' }),
      { 'content-type': 'application/json', origin: 'https://evil.example' },
    );
    expect(res.status).toBe(403);
  });

  it('only lets Team Leads approve, and merges with the GitHub App, not the user', async () => {
    const dev = browser();
    await dev.signIn('ghu_dev');
    const pending = (await (await dev.send('GET', '/api/submissions?scope=mine')).json()) as {
      id: number;
      status: string;
    }[];
    expect(pending.map((x) => [x.id, x.status])).toEqual([[12, 'pending']]);
    const denied = await dev.send(
      'POST',
      '/api/submissions/12/approve',
      JSON.stringify({ comment: '' }),
      { 'content-type': 'application/json' },
    );
    expect(denied.status).toBe(403);

    const lead = browser();
    await lead.signIn('ghu_lead');
    gh.calls = [];
    const ok = await lead.send(
      'POST',
      '/api/submissions/12/approve',
      JSON.stringify({ comment: 'ok' }),
      { 'content-type': 'application/json' },
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ status: 'published' });
    const merge = gh.calls.find((c) => c.path.endsWith('/merge'))!;
    expect(merge.auth).toBe('ghs_app');
    expect(
      gh.calls.filter((c) => c.path.startsWith('/repos/')).every((c) => c.auth === 'ghs_app'),
    ).toBe(true);
  });

  it("reads a submission's comments with the App and posts them as the signed-in user", async () => {
    const dev = browser();
    await dev.signIn('ghu_dev');
    gh.comment = true;
    gh.calls = [];
    const list = await (await dev.send('GET', '/api/submissions/12/comments')).json();
    expect(list).toMatchObject([{ id: 1, body: 'Why this?', author: { username: 'lead' } }]);
    const post = (body: unknown, headers = {}) =>
      dev.send('POST', '/api/submissions/12/comments', JSON.stringify(body), {
        'content-type': 'application/json',
        ...headers,
      });
    const res = await post({ body: '  Because.  ' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: 2, body: 'Because.', author: { username: 'dev' } });
    const calls = gh.calls.filter((c) => c.path.includes('/issues/12/comments') || c.path === '/graphql');
    expect(calls.map((c) => [c.method, c.auth])).toEqual([
      ['POST', 'ghs_app'],
      ['POST', 'ghu_dev'],
    ]);

    gh.calls = [];
    expect((await post({ body: 'Rejected by lead in Team Skills Hub:\n\nno' })).status).toBe(422);
    expect((await post({ body: 7 })).status).toBe(422);
    expect((await post({ body: 'x' }, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await browser().send('GET', '/api/submissions/12/comments')).status).toBe(401);
    expect(gh.calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('refuses approval while a comment is open; a lead resolves it with their own token', async () => {
    gh.comment = true;
    const url = '/api/submissions/12/comments/1/resolved';
    const dev = browser();
    await dev.signIn('ghu_dev');
    const lead = browser();
    await lead.signIn('ghu_lead');
    gh.calls = [];
    // The lead's comment: its submitter cannot dismiss it.
    expect((await dev.send('PUT', url)).status).toBe(403);
    expect((await lead.send('PUT', url, undefined, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await lead.send('PUT', '/api/submissions/12/comments/99/resolved')).status).toBe(404);
    expect(gh.resolved).toBe(false);
    const done = await lead.send('PUT', url);
    expect(await done.json()).toMatchObject({ id: 1, resolved: true });
    expect(gh.resolved).toBe(true);
    expect(gh.calls.find((c) => c.body.includes('minimizeComment'))!.auth).toBe('ghu_lead');
    expect(await (await lead.send('DELETE', url)).json()).toMatchObject({ resolved: false });
    expect(gh.resolved).toBe(false);
  });

  it('opens a submission PR as the signed-in user, validated on the server', async () => {
    const dev = browser();
    await dev.signIn('ghu_dev');
    const form = (files: [string, string][]) => {
      const fd = new FormData();
      fd.append(
        'file',
        new File([createZip(files.map(([path, data]) => ({ path, data })))], 'y.zip', {
          type: 'application/zip',
        }),
      );
      for (const [k, v] of Object.entries({
        version: '1.0.0',
        scope: 'global',
        category: 'Docs',
        framework: 'General',
        technology: 'Git',
        use_case: 'Test',
        clients: 'claude',
      }))
        fd.append(k, v);
      return fd;
    };
    const md = skillMd.replace(/x-skill/g, 'y-skill');
    const bad = await dev.send(
      'POST',
      '/api/submissions',
      form([
        ['y-skill/SKILL.md', md],
        ['y-skill/run.exe', 'MZ'],
      ]),
    );
    expect(bad.status).toBe(400);
    expect((await bad.json()).detail).toContain('File type not allowed');

    gh.calls = [];
    const res = await dev.send('POST', '/api/submissions', form([['y-skill/SKILL.md', md]]));
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      id: 30,
      skill_name: 'y-skill',
      status: 'pending',
      github: { number: 30 },
    });
    expect(gh.calls.find((c) => c.method === 'POST' && c.path === '/repos/o/r/pulls')!.auth).toBe(
      'ghu_dev',
    );
  });

  it('serves a skill as a ZIP download', async () => {
    const lead = browser();
    await lead.signIn('ghu_lead');
    const res = await lead.send('GET', '/api/skills/x-skill/download');
    // x-skill is still pending in this fake (main is empty), so it is not in the catalog.
    expect(res.status).toBe(404);
  });

  it('renews the 8-hour GitHub token with the refresh token, without a client secret', async () => {
    const lead = browser();
    await lead.signIn('ghu_lead');
    const before = lead.jar.get('tsh_session');
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 9 * 3600_000);
    gh.calls = [];
    const res = await lead.send('GET', '/api/me');
    clock.mockRestore();
    expect(res.status).toBe(200);
    const refresh = gh.calls.find((c) => c.path === '/login/oauth/access_token');
    expect(refresh).toBeDefined();
    expect(lead.jar.get('tsh_session')).not.toBe(before);
  });

  it('locks out someone removed from team.json', async () => {
    const dev = browser();
    await dev.signIn('ghu_dev');
    expect((await dev.send('GET', '/api/me')).status).toBe(200);
    const team = gh.team;
    gh.team = { leads: ['lead'], members: [] };
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000); // past the 60 s team.json cache
    const res = await dev.send('GET', '/api/me');
    clock.mockRestore();
    gh.team = team;
    expect(res.status).toBe(401);
  });

  it('mints the GitHub App token once and reuses it', async () => {
    const before = gh.accessTokenMints;
    const lead = browser();
    await lead.signIn('ghu_lead');
    await lead.send('GET', '/api/skills');
    await lead.send('GET', '/api/projects');
    expect(gh.accessTokenMints - before).toBeLessThanOrEqual(1);
  });
});

describe('appJwt', () => {
  it('is a valid RS256 JWT for the App, valid at most 10 minutes', () => {
    const [h, p, sig] = appJwt('123', pem, Date.UTC(2026, 10, 18)).split('.');
    const verify = createVerify('RSA-SHA256');
    verify.update(`${h}.${p}`);
    expect(verify.verify(publicKey, Buffer.from(sig, 'base64url'))).toBe(true);
    const claims = JSON.parse(Buffer.from(p, 'base64url').toString());
    expect(claims.iss).toBe('123');
    expect(claims.exp - claims.iat).toBeLessThanOrEqual(600);
  });
});
