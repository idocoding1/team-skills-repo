import { GitHubClient, GitHubError, metadataYaml, parseMetadataYaml, starMarker } from './github';
import { Submission } from './models';

describe('metadataYaml', () => {
  it('writes metadata/<name>.yaml in the documented format', () => {
    const sub = {
      skill_name: 'angular-component-review',
      version: '1.0.0',
      submitter: { username: 'dana' },
      metadata: {
        version: '1.0.0',
        scope: 'project',
        project: 'El Al',
        category: 'Frontend',
        framework: 'Angular',
        technology: 'TypeScript',
        use_case: 'Code Review',
        tags: ['signals', 'angular'],
        clients: ['claude', 'codex'],
        changelog: 'First: initial version',
      },
    } as unknown as Submission;
    expect(metadataYaml(sub)).toBe(
      [
        'name: angular-component-review',
        'version: 1.0.0',
        'scope: project',
        'project: El Al',
        'category: Frontend',
        'framework: Angular',
        'technology: TypeScript',
        'use_case: Code Review',
        'tags: [angular, signals]',
        'clients: [claude, codex]',
        'owner: dana',
        'changelog: "First: initial version"',
        '',
      ].join('\n'),
    );
  });

  it('omits project for global skills', () => {
    const sub = {
      skill_name: 'x',
      version: '1.0.0',
      submitter: { username: 'a' },
      metadata: {
        scope: 'global',
        project: null,
        category: 'C',
        framework: 'F',
        technology: 'T',
        use_case: 'U',
        tags: [],
        clients: ['claude'],
      },
    } as unknown as Submission;
    expect(metadataYaml(sub)).not.toContain('project:');
  });
});

describe('GitHubClient.team', () => {
  const client = new GitHubClient();
  const respond = (status: number, body: string) =>
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body, { status }));
  afterEach(() => vi.restoreAllMocks());

  it('parses team.json and ignores invalid entries', async () => {
    respond(
      200,
      JSON.stringify({ leads: ['ido', ''], members: ['dana', 3], allow_self_review: true }),
    );
    expect(await client.team()).toEqual({
      leads: ['ido'],
      members: ['dana'],
      projects: [],
    });
  });

  it('explains a missing file and a team without leads', async () => {
    respond(404, JSON.stringify({ message: 'Not Found' }));
    await expect(client.team()).rejects.toThrow(/team\.json was not found/);
    respond(200, JSON.stringify({ leads: [], members: ['dana'] }));
    await expect(client.team()).rejects.toBeInstanceOf(GitHubError);
  });
});

describe('GitHubClient.publish', () => {
  const client = new GitHubClient();
  const pr = { number: 7, url: 'u', branch: 'submit/x-v1.0.0-abc' };
  const sub = {
    skill_name: 'x',
    version: '1.0.0',
    content_hash: 'sha256:1',
    id: 3,
    submitter: { username: 'dana' },
  } as unknown as Submission;

  /** Fakes the GitHub API by method + path; `review` decides the answer to the approval. */
  let mergeability: Response[] = [];
  const fakeGitHub = (review: Response) => {
    const calls: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const path = String(input).replace(/^https:\/\/api\.github\.com\/repos\/[^/]+\/[^/]+/, '');
      const method = init?.method ?? 'GET';
      calls.push(`${method} ${path}`);
      if (path.endsWith('/reviews')) return review;
      if (method === 'GET' && path === '/pulls/7')
        return (
          mergeability.shift() ??
          new Response(JSON.stringify({ mergeable: true, mergeable_state: 'clean' }))
        );
      if (path.startsWith('/git/ref/'))
        return new Response(JSON.stringify({ object: { sha: 'head' } }));
      if (path.startsWith('/git/commits/'))
        return new Response(JSON.stringify({ tree: { sha: 't' } }));
      if (path.endsWith('/merge')) return new Response(JSON.stringify({ sha: 'merged' }));
      if (method === 'DELETE') return new Response(null, { status: 204 });
      return new Response(JSON.stringify({ sha: 'new' }), { status: 201 });
    });
    return calls;
  };
  beforeEach(() => {
    client.save({ repo: 'o/r', token: 't' });
    mergeability = [];
    GitHubClient.mergeCheckTimeoutMs = 3_000;
  });
  afterEach(() => vi.restoreAllMocks());

  it('approves the pull request on GitHub before merging it', async () => {
    const calls = fakeGitHub(new Response(JSON.stringify({ id: 1 })));
    expect(await client.publish(sub, pr, {}, 'bob')).toBe('merged');
    const review = calls.findIndex((c) => c === 'POST /pulls/7/reviews');
    expect(review).toBeGreaterThan(calls.findIndex((c) => c.startsWith('PATCH /git/refs/')));
    expect(review).toBeLessThan(calls.findIndex((c) => c === 'PUT /pulls/7/merge'));
  });

  it("merges a lead's own submission without a GitHub approval (GitHub forbids self-approval)", async () => {
    const calls = fakeGitHub(new Response(JSON.stringify({ id: 1 })));
    expect(await client.publish(sub, pr, {}, 'Dana')).toBe('merged');
    expect(calls).not.toContain('POST /pulls/7/reviews');
    expect(calls).toContain('PUT /pulls/7/merge');
  });

  it('explains the ruleset settings when GitHub blocks merging your own submission', async () => {
    const calls = fakeGitHub(new Response(JSON.stringify({ id: 1 })));
    vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
      const path = String(input);
      calls.push(`${init?.method ?? 'GET'} ${path}`);
      if (path.endsWith('/merge'))
        return new Response(JSON.stringify({ message: 'Repository rule violations found' }), {
          status: 405,
        });
      if (path.endsWith('/pulls/7')) return new Response(JSON.stringify({ mergeable: true }));
      if (path.includes('/git/ref/'))
        return new Response(JSON.stringify({ object: { sha: 'head' } }));
      if (path.includes('/git/commits/'))
        return new Response(JSON.stringify({ tree: { sha: 't' } }));
      return new Response(JSON.stringify({ sha: 'new' }), { status: 201 });
    });
    await expect(client.publish(sub, pr, {}, 'dana')).rejects.toThrow(
      /Require review from Code Owners/,
    );
  });

  it("waits for GitHub's mergeability check before merging", async () => {
    vi.useFakeTimers();
    mergeability = [new Response(JSON.stringify({ mergeable: null, mergeable_state: 'unknown' }))];
    const calls = fakeGitHub(new Response(JSON.stringify({ id: 1 })));
    const done = client.publish(sub, pr, {}, 'bob');
    await vi.advanceTimersByTimeAsync(1000);
    expect(await done).toBe('merged');
    expect(calls.filter((c) => c === 'GET /pulls/7')).toHaveLength(2);
    vi.useRealTimers();
  });

  it('reports merge conflicts instead of merging', async () => {
    mergeability = [new Response(JSON.stringify({ mergeable: false, mergeable_state: 'dirty' }))];
    const calls = fakeGitHub(new Response(JSON.stringify({ id: 1 })));
    await expect(client.publish(sub, pr, {}, 'bob')).rejects.toThrow(/merge conflicts/);
    expect(calls).not.toContain('PUT /pulls/7/merge');
  });

  it('never lets the browser cache GitHub answers', async () => {
    fakeGitHub(new Response(JSON.stringify({ id: 1 })));
    await client.publish(sub, pr, {}, 'bob');
    for (const [, init] of vi.mocked(globalThis.fetch).mock.calls) {
      expect((init as RequestInit).cache).toBe('no-store');
    }
  });

  it('re-reads the branch once when GitHub says the update is not a fast forward', async () => {
    const calls = fakeGitHub(new Response(JSON.stringify({ id: 1 })));
    const base = vi.mocked(globalThis.fetch).getMockImplementation()!;
    let patches = 0;
    vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
      if ((init?.method ?? 'GET') === 'PATCH' && patches++ === 0) {
        calls.push('PATCH (rejected)');
        return new Response(JSON.stringify({ message: 'Update is not a fast forward' }), {
          status: 422,
        });
      }
      return base(input, init);
    });
    expect(await client.publish(sub, pr, {}, 'bob')).toBe('merged');
    expect(calls.filter((c) => c.startsWith('GET /git/ref/'))).toHaveLength(2);
  });

  it('retries the merge when GitHub still says "not mergeable"', async () => {
    vi.useFakeTimers();
    const calls = fakeGitHub(new Response(JSON.stringify({ id: 1 })));
    const base = vi.mocked(globalThis.fetch).getMockImplementation()!;
    let merges = 0;
    vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
      if (String(input).endsWith('/merge') && merges++ === 0) {
        return new Response(JSON.stringify({ message: 'Pull Request is not mergeable' }), {
          status: 405,
        });
      }
      return base(input, init);
    });
    const done = client.publish(sub, pr, {}, 'bob');
    await vi.advanceTimersByTimeAsync(2000);
    expect(await done).toBe('merged');
    expect(merges).toBe(2);
    expect(calls.filter((c) => c === 'GET /pulls/7').length).toBeGreaterThanOrEqual(2);
    vi.useRealTimers();
  });
});

describe('parseMetadataYaml', () => {
  it('reads back what metadataYaml writes', () => {
    const sub = {
      skill_name: 'x',
      version: '1.2.3',
      submitter: { username: 'dana' },
      metadata: {
        scope: 'project',
        project: 'El Al',
        category: 'Frontend',
        framework: 'Angular',
        technology: 'TS',
        use_case: 'Code Review',
        tags: ['b', 'a'],
        clients: ['claude'],
        changelog: 'Fix: colons',
      },
    } as unknown as Submission;
    expect(parseMetadataYaml(metadataYaml(sub))).toEqual({
      name: 'x',
      version: '1.2.3',
      scope: 'project',
      project: 'El Al',
      category: 'Frontend',
      framework: 'Angular',
      technology: 'TS',
      use_case: 'Code Review',
      tags: ['a', 'b'],
      clients: ['claude'],
      owner: 'dana',
      changelog: 'Fix: colons',
    });
  });
});

describe('GitHubClient.listSubmissionPullRequests', () => {
  const client = new GitHubClient();
  beforeEach(() => client.save({ repo: 'o/r', token: 't' }));
  afterEach(() => vi.restoreAllMocks());

  it('reads open submission PRs with their skill files, metadata and approval record', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const path = String(input).replace(
        `https://api.github.com/repos/${client.settings().repo}`,
        '',
      );
      const json = (b: unknown) => new Response(JSON.stringify(b));
      if (path.startsWith('/pulls?'))
        return json([
          {
            number: 12,
            html_url: 'h12',
            created_at: 'c',
            state: 'open',
            closed_at: null,
            merged_at: null,
            merge_commit_sha: null,
            user: { login: 'ido' },
            head: {
              ref: 'submit/my-skill-v1.0.0-29ac71',
              sha: 'h',
              repo: { full_name: client.settings().repo },
            },
            base: { ref: 'main' },
          },
          {
            number: 9,
            html_url: 'h9',
            created_at: 'c',
            user: { login: 'ido' },
            head: { ref: 'update-ruleset', sha: 'x', repo: { full_name: client.settings().repo } },
            base: { ref: 'main' },
          },
        ]);
      if (path.startsWith('/git/trees/h'))
        return json({
          tree: [
            { path: 'skills/my-skill/SKILL.md', type: 'blob' },
            { path: 'skills/my-skill/references/a.md', type: 'blob' },
            { path: 'skills/other/SKILL.md', type: 'blob' },
            { path: 'metadata/my-skill.yaml', type: 'blob' },
            { path: 'approvals/my-skill/1.0.0.json', type: 'blob' },
          ],
        });
      if (path.startsWith('/contents/skills/my-skill/SKILL.md')) return new Response('skill body');
      if (path.startsWith('/contents/skills/my-skill/references/a.md')) return new Response('ref');
      if (path.startsWith('/contents/metadata/my-skill.yaml'))
        return new Response('scope: global\ntags: [a, b]\n');
      if (path.startsWith('/contents/approvals/')) return new Response('{"approved_by":"ido"}');
      return new Response('{}', { status: 404 });
    });
    const [r, ...rest] = await client.listSubmissionPullRequests();
    expect(rest).toHaveLength(0);
    expect(r).toEqual({
      pr: { number: 12, url: 'h12', branch: 'submit/my-skill-v1.0.0-29ac71' },
      author: 'ido',
      createdAt: 'c',
      name: 'my-skill',
      version: '1.0.0',
      files: { 'SKILL.md': 'skill body', 'references/a.md': 'ref' },
      metadata: { scope: 'global', tags: ['a', 'b'] },
      approval: { approved_by: 'ido' },
      state: 'open',
      closedAt: null,
      mergeSha: null,
      rejection: null,
    });
  });
});

describe('GitHubClient stars', () => {
  const client = new GitHubClient();
  beforeEach(() => client.save({ repo: 'o/r', token: 't' }));
  afterEach(() => vi.restoreAllMocks());

  /** Answers GitHub calls from a list of [method, path prefix, status, body]; records every call. */
  function fakeGitHub(routes: [string, string, number, unknown][]) {
    const calls: { method: string; path: string; body: unknown }[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const path = String(input).replace(/^https:\/\/api\.github\.com\/repos\/[^/]+\/[^/]+/, '');
      const method = init?.method ?? 'GET';
      calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const hit = routes.find(([m, p]) => m === method && path.startsWith(p));
      if (!hit) return new Response(JSON.stringify({ message: 'not faked' }), { status: 404 });
      return new Response(hit[2] === 204 ? null : JSON.stringify(hit[3]), { status: hit[2] });
    });
    return calls;
  }
  const issue = (number: number, name: string | null, plusOne = 0, pr = false) => ({
    number,
    body: name ? `Stars\n\n${starMarker(name)}` : 'something else',
    reactions: { '+1': plusOne, heart: 5 },
    ...(pr ? { pull_request: {} } : {}),
  });

  it('lists tracking issues by label, counting 👍 only, oldest first, skipping PRs and others', async () => {
    const calls = fakeGitHub([
      [
        'GET',
        '/issues?',
        200,
        [
          issue(3, 'sql-guide', 4),
          issue(4, null, 9),
          issue(5, 'pr-skill', 2, true),
          issue(8, 'sql-guide', 1),
        ],
      ],
    ]);
    expect(await client.listStarIssues()).toEqual([
      { name: 'sql-guide', issue: 3, count: 4, locked: false },
    ]);
    expect(calls[0].path).toContain('labels=skill-stars');
    expect(calls[0].path).toContain('direction=asc');
  });

  it('opens an unlocked tracking issue with the label and marker (label may already exist)', async () => {
    const calls = fakeGitHub([
      ['POST', '/labels', 422, { message: 'already_exists' }],
      ['POST', '/issues', 201, { number: 7 }],
      ['GET', '/issues?', 200, [issue(7, 'sql-guide')]],
    ]);
    expect(await client.createStarIssue('sql-guide')).toBe(7);
    const created = calls.find((c) => c.method === 'POST' && c.path === '/issues')!.body as {
      body: string;
      labels: string[];
    };
    expect(created.labels).toEqual(['skill-stars']);
    expect(created.body).toContain(starMarker('sql-guide'));
    // A locked issue refuses reactions made through the app (403), so it must stay unlocked.
    expect(calls.some((c) => c.path.endsWith('/lock'))).toBe(false);
  });

  it('keeps the older issue when two were opened at once, and closes the new one', async () => {
    const calls = fakeGitHub([
      ['POST', '/labels', 201, {}],
      ['POST', '/issues', 201, { number: 7 }],
      ['GET', '/issues?', 200, [issue(5, 'sql-guide'), issue(7, 'sql-guide')]],
      ['PATCH', '/issues/7', 200, {}],
    ]);
    expect(await client.createStarIssue('sql-guide')).toBe(5);
    expect(calls.find((c) => c.method === 'PATCH')!.body).toMatchObject({ state: 'closed' });
  });

  it("adds a 👍 reaction, and removes only the given user's own", async () => {
    const calls = fakeGitHub([
      ['POST', '/issues/5/reactions', 201, { id: 20 }],
      [
        'GET',
        '/issues/5/reactions?',
        200,
        [
          { id: 11, user: { login: 'Other' } },
          { id: 12, user: { login: 'Dana' } },
        ],
      ],
      ['DELETE', '/issues/5/reactions/12', 204, null],
    ]);
    await client.addStar(5);
    expect(calls[0]).toMatchObject({ method: 'POST', body: { content: '+1' } });
    await client.removeStar(5, 'dana');
    expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.path)).toEqual([
      '/issues/5/reactions/12',
    ]);
    calls.length = 0;
    await client.removeStar(5, 'nobody');
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
  });
});

describe('GitHubClient comments', () => {
  const client = new GitHubClient({ repo: 'o/r', token: 't' });
  afterEach(() => vi.unstubAllGlobals());
  const answers = (...bodies: unknown[]) => {
    const sent: { url: string; body: { query?: string; body?: string; variables?: Record<string, unknown> } }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      sent.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify(bodies.shift()), { status: 200 });
    });
    return sent;
  };
  const page = (id: number, body: string, endCursor: string | null, over = {}) => ({
    data: {
      repository: {
        pullRequest: {
          comments: {
            nodes: [{ id: `n${id}`, fullDatabaseId: String(id), body, createdAt: 'd', url: 'u', isMinimized: false, author: { login: 'dana', __typename: 'User' }, ...over }],
            pageInfo: { hasNextPage: !!endCursor, endCursor },
          },
        },
      },
    },
  });

  it('reads every page, with replies, resolved threads and deleted accounts', async () => {
    const sent = answers(
      page(3_000_000_000, 'Why?', 'c1', { isMinimized: true }),
      page(3_000_000_001, 'Because\n\n<!-- team-skills-hub:reply-to:3000000000 -->', null, { author: null }),
    );
    expect(await client.listComments(7)).toMatchObject([
      { id: 3_000_000_000, body: 'Why?', replyTo: null, resolved: true, login: 'dana' },
      { id: 3_000_000_001, body: 'Because', replyTo: 3_000_000_000, resolved: false, login: 'ghost' },
    ]);
    expect(sent.map((x) => x.body.variables!['after'])).toEqual([null, 'c1']);
  });

  it('marks a reply on GitHub, and reports GraphQL errors sent with status 200', async () => {
    const sent = answers(
      { id: 9, node_id: 'n9', body: 'ok\n\n<!-- team-skills-hub:reply-to:5 -->', html_url: 'u', created_at: 'd', user: { login: 'dana' } },
      { data: null, errors: [{ message: 'Resource not accessible by integration' }] },
    );
    expect(await client.addComment(7, 'ok', 5)).toMatchObject({ id: 9, body: 'ok', replyTo: 5 });
    expect(sent[0].body.body).toContain('reply-to:5');
    await expect(client.setCommentResolved('n9', true)).rejects.toThrow(/not accessible/);
  });
});
