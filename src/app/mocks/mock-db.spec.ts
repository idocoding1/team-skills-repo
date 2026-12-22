import {
  SkillDetail,
  SkillSummary,
  StarState,
  Stats,
  Submission,
  SubmissionComment,
  SubmissionCompare,
  SubmissionDetail,
} from '../core/models';
import { github, GitHubError, RemoteSubmission } from '../core/github';
import { createZip } from '../core/zip-writer';
import { FIXTURES } from './fixtures';
import { ApiError, BinaryBody, MockDb, MockRequest, TextBody } from './mock-db';
import { readZip } from './zip';
import { SAMPLE_ZIPS } from './sample-zips.spec-data';

const db = new MockDb(FIXTURES);

const call = (username: string | null, method: string, url: string, body: unknown = null) => {
  const u = new URL(url, 'http://mock');
  const req: MockRequest = { method, path: u.pathname, query: u.searchParams, body, username };
  return db.handle(req);
};

const fail = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as ApiError;
  }
  throw new Error('expected an ApiError');
};

const upload = (file: string, fields: Record<string, string>) => {
  const fd = new FormData();
  const bytes = Uint8Array.from(atob(SAMPLE_ZIPS[file]), (c) => c.charCodeAt(0));
  fd.append('file', new File([bytes], file, { type: 'application/zip' }));
  for (const [k, v] of Object.entries({
    scope: 'project',
    project: 'Econergy',
    category: 'Data',
    framework: 'General',
    technology: 'SQL',
    use_case: 'Code Review',
    clients: 'claude,codex',
    ...fields,
  })) {
    fd.append(k, v);
  }
  return fd;
};

describe('MockDb', () => {
  beforeEach(() => db.reset());

  it('serves the catalog, facets and files', async () => {
    const skills = (await call('alice', 'GET', '/api/skills')) as SkillSummary[];
    expect(skills).toHaveLength(7);
    const react = (await call('alice', 'GET', '/api/skills?q=react&client=both')) as SkillSummary[];
    expect(react.map((s) => s.name)).toContain('react-code-review');
    const facets = (await call('alice', 'GET', '/api/facets')) as {
      category: { value: string }[];
      project: { value: string }[];
    };
    expect(facets.category.map((c) => c.value)).toContain('Data');
    expect(facets.project.map((c) => c.value)).toContain('El Al');
    const portal = (await call('alice', 'GET', '/api/skills?project=El%20Al')) as SkillSummary[];
    expect(portal.map((s) => s.name).sort()).toEqual(['nextjs-performance', 'react-code-review']);
    const d = (await call('alice', 'GET', '/api/skills/sql-style-guide')) as SkillDetail;
    expect(d.files.map((f) => f.path)).toEqual(['SKILL.md', 'references/examples.md']);
    const f = await call(
      'alice',
      'GET',
      '/api/skills/sql-style-guide/files/references/examples.md',
    );
    expect(f).toBeInstanceOf(TextBody);
    expect((await fail(call('alice', 'GET', '/api/skills/nope'))).status).toBe(404);
  });

  it('lists the projects with counts and only accepts listed projects', async () => {
    const projects = (await call('alice', 'GET', '/api/projects')) as {
      name: string;
      skills: number;
      pending: number;
    }[];
    expect(projects.map((p) => p.name)).toEqual([
      'El Al',
      'Applied',
      'Isortel',
      'Petah Tikva Municipality',
      'Ashtrom Industries',
      'A.L. Filter',
      'Econergy',
    ]);
    expect(projects.find((p) => p.name === 'El Al')!.skills).toBe(2);
    const bad = await fail(
      call(
        'dana',
        'POST',
        '/api/submissions',
        upload('force-push-deploy-1.0.0.zip', { version: '1.0.1', project: 'Nope' }),
      ),
    );
    expect(bad.status).toBe(422);
    expect((bad.errors as { field: string }[]).some((e) => e.field === 'project')).toBe(true);
  });

  it('separates global and project-specific skills', async () => {
    const global = (await call('alice', 'GET', '/api/skills?scope=global')) as SkillSummary[];
    expect(global.map((s) => s.name).sort()).toEqual(['git-commit-message', 'security-audit']);
    expect(global.every((s) => s.project === null)).toBe(true);
    const scoped = (await call('alice', 'GET', '/api/skills?scope=project')) as SkillSummary[];
    expect(scoped.every((s) => !!s.project)).toBe(true);
    const missing = await fail(
      call(
        'dana',
        'POST',
        '/api/submissions',
        upload('force-push-deploy-1.0.0.zip', { version: '1.0.1', project: '' }),
      ),
    );
    expect((missing.errors as { field: string }[]).some((e) => e.field === 'project')).toBe(true);
  });

  it('enforces visibility and review permissions', async () => {
    expect((await fail(call('alice', 'GET', '/api/submissions?scope=all'))).status).toBe(403);
    expect((await fail(call('alice', 'GET', '/api/approvals/pending'))).status).toBe(403);
    expect((await fail(call(null, 'GET', '/api/stats'))).status).toBe(401);
    const pending = (await call('bob', 'GET', '/api/approvals/pending')) as Submission[];
    expect(pending.length).toBeGreaterThan(0);
    const dana = pending.find((s) => s.submitter.username === 'dana')!;
    expect((await fail(call('alice', 'GET', `/api/submissions/${dana.id}`))).status).toBe(403);
    expect(
      (await fail(call('alice', 'POST', `/api/submissions/${dana.id}/approve`, { comment: '' })))
        .status,
    ).toBe(403);
    const reject = await fail(
      call('bob', 'POST', `/api/submissions/${dana.id}/reject`, { comment: ' ' }),
    );
    expect(reject.detail).toBe('A rejection comment is required');
  });

  it("lets the submitter and Team Leads discuss a submission, and nobody else", async () => {
    const all = (await call('bob', 'GET', '/api/submissions?scope=all')) as Submission[];
    const sub = all.find((s) => s.submitter.username === 'alice')!;
    const url = `/api/submissions/${sub.id}/comments`;
    expect(await call('alice', 'GET', url)).toEqual([]);
    await call('bob', 'POST', url, { body: 'Can you add an example?' });
    await call('alice', 'POST', url, { body: ' Done \n' });
    const list = (await call('bob', 'GET', url)) as SubmissionComment[];
    expect(list.map((c) => [c.author.username, c.body])).toEqual([
      ['bob', 'Can you add an example?'],
      ['alice', 'Done'],
    ]);
    for (const body of ['   ', 'x'.repeat(10_001), 'Rejected by bob in Team Skills Hub: no', undefined])
      expect((await fail(call('alice', 'POST', url, { body }))).status).toBe(422);
    const other = (await call('alice', 'GET', '/api/users') as { username: string; role: string }[]).find(
      (u) => u.role === 'employee' && u.username !== 'alice',
    );
    if (other) {
      expect((await fail(call(other.username, 'GET', url))).status).toBe(403);
      expect((await fail(call(other.username, 'POST', url, { body: 'hi' }))).status).toBe(403);
    }
  });

  it('blocks approval until every thread is resolved', async () => {
    const all = (await call('bob', 'GET', '/api/submissions?scope=all')) as Submission[];
    const sub = all.find((s) => s.submitter.username === 'alice' && s.status === 'pending')!;
    const url = `/api/submissions/${sub.id}`;
    const say = (who: string, body: string, reply_to?: number) =>
      call(who, 'POST', `${url}/comments`, { body, reply_to }) as Promise<SubmissionComment>;
    const lead = await say('bob', 'Add an example');
    const own = await say('alice', 'Is the name ok?');
    const reply = await say('alice', 'Added', lead.id);
    expect(reply.reply_to).toBe(lead.id);
    expect((await fail(say('alice', 'x', reply.id))).status).toBe(404);
    expect((await fail(say('alice', 'x <!-- team-skills-hub:reply-to:1 -->'))).status).toBe(422);

    const approve = () => call('bob', 'POST', `${url}/approve`, { comment: '' });
    const blocked = await fail(approve());
    expect(blocked.status).toBe(409);
    expect(blocked.detail).toContain('2 still open'); // a reply is not a thread of its own
    expect((await fail(call('alice', 'PUT', `${url}/comments/${lead.id}/resolved`))).status).toBe(403);
    await call('alice', 'PUT', `${url}/comments/${own.id}/resolved`);
    await call('bob', 'PUT', `${url}/comments/${lead.id}/resolved`);
    await call('bob', 'DELETE', `${url}/comments/${lead.id}/resolved`);
    expect((await fail(approve())).detail).toContain('1 still open');
    await call('bob', 'PUT', `${url}/comments/${lead.id}/resolved`);
    expect(((await approve()) as Submission).status).toBe('published');
  });

  it('approves an update and publishes the new version', async () => {
    const all = (await call('bob', 'GET', '/api/submissions?scope=all')) as Submission[];
    const update = all.find((s) => s.skill_name === 'sql-style-guide' && s.status === 'pending')!;
    const res = (await call('bob', 'POST', `/api/submissions/${update.id}/approve`, {
      comment: 'LGTM',
    })) as Submission;
    expect(res.status).toBe('published');
    expect(res.approvals[0].commit_sha).toMatch(/^[0-9a-f]{40}$/);
    const d = (await call('alice', 'GET', '/api/skills/sql-style-guide')) as SkillDetail;
    expect(d.version).toBe('1.1.0');
    expect(d.versions.map((v) => v.version)).toEqual(['1.1.0', '1.0.0']);
    const old = (await call(
      'alice',
      'GET',
      '/api/skills/sql-style-guide?version=1.0.0',
    )) as SkillDetail;
    expect(old.selected_version).toBe('1.0.0');
    const stats = (await call('bob', 'GET', '/api/stats')) as Stats;
    expect(stats.recent_activity[0].action).toBe('skill.published');
  });

  it('compares an update with the published version', async () => {
    const all = (await call('bob', 'GET', '/api/submissions?scope=all')) as Submission[];
    const update = all.find((s) => s.skill_name === 'sql-style-guide' && s.status === 'pending')!;
    const c = (await call(
      'bob',
      'GET',
      `/api/submissions/${update.id}/compare`,
    )) as SubmissionCompare;
    expect(c.base_version).toBe('1.0.0');
    expect(c.head_version).toBe('1.1.0');
    expect(c.files.find((f) => f.path === 'SKILL.md')!.status).toBe('modified');
    expect(c.files.find((f) => f.path === 'references/examples.md')!.status).toBe('unchanged');

    const fresh = all.find((s) => !s.is_update && s.status === 'pending')!;
    const n = (await call(
      'bob',
      'GET',
      `/api/submissions/${fresh.id}/compare`,
    )) as SubmissionCompare;
    expect(n.base_version).toBeNull();
    expect(n.files.every((f) => f.status === 'added')).toBe(true);
  });

  it('accepts a single .md file as SKILL.md', async () => {
    const md =
      '---\nname: commit-helper\ndescription: Writes commit messages. Use when the user asks for a commit message.\n---\n\n# Commit helper\n\nWrite short, imperative subjects.\n';
    const fd = new FormData();
    fd.append('file', new File([md], 'SKILL.md', { type: 'text/markdown' }));
    for (const [k, v] of Object.entries({
      version: '1.0.0',
      scope: 'global',
      category: 'General',
      framework: 'Git',
      technology: 'Git',
      use_case: 'Productivity',
      clients: 'claude,codex',
    }))
      fd.append(k, v);
    const sub = (await call('alice', 'POST', '/api/submissions', fd)) as Submission;
    expect(sub.skill_name).toBe('commit-helper');
    expect(sub.files.map((f) => f.path)).toEqual(['SKILL.md']);
    expect(sub.validation.some((c) => c.id === 'upload.markdown')).toBe(true);
    expect(sub.compatibility.portable).toBe(true);
    expect(sub.metadata.scope).toBe('global');
    expect(sub.metadata.project).toBeNull();

    const bad = new FormData();
    bad.append('file', new File(['# no frontmatter'], 'notes.md'));
    for (const [k, v] of Object.entries({
      version: '1.0.0',
      project: 'x',
      category: 'x',
      framework: 'x',
      technology: 'x',
      use_case: 'x',
      clients: 'claude',
    }))
      bad.append(k, v);
    expect((await fail(call('alice', 'POST', '/api/submissions', bad))).status).toBe(422);

    const txt = new FormData();
    txt.append('file', new File(['hello'], 'notes.txt'));
    expect((await fail(call('alice', 'POST', '/api/submissions', txt))).status).toBe(400);
  });

  it('accepts real ZIP uploads and refuses invalid ones', async () => {
    const traversal = await fail(
      call(
        'alice',
        'POST',
        '/api/submissions',
        upload('invalid-path-traversal.zip', { version: '1.0.0' }),
      ),
    );
    expect(traversal.status).toBe(400);
    const bad = await fail(
      call(
        'alice',
        'POST',
        '/api/submissions',
        upload('invalid-frontmatter.zip', { version: '1.0.0' }),
      ),
    );
    expect(bad.status).toBe(422);
    expect((bad.errors as { level: string }[]).some((c) => c.level === 'fail')).toBe(true);
    const open = await fail(
      call(
        'alice',
        'POST',
        '/api/submissions',
        upload('sql-style-guide-1.1.0.zip', { version: '1.1.0' }),
      ),
    );
    expect(open.status).toBe(409);

    const created = (await call(
      'dana',
      'POST',
      '/api/submissions',
      upload('force-push-deploy-1.0.0.zip', { version: '1.0.1' }),
    )) as Submission;
    expect(created.status).toBe('pending');
    expect(created.skill_name).toBe('force-push-deploy');
    const detail = (await call(
      'dana',
      'GET',
      `/api/submissions/${created.id}`,
    )) as SubmissionDetail;
    expect(detail.skill_md).toContain('name: force-push-deploy');
    const mine = (await call('dana', 'GET', '/api/submissions?scope=mine')) as Submission[];
    expect(mine[0].id).toBe(created.id);
  });

  it('accepts a skill zipped on macOS (__MACOSX and .DS_Store) or with SKILL.md at the top level', async () => {
    const md = '---\nname: release-announcement\ndescription: Writes release announcements from merged changes. Use when the user asks for release notes.\n---\n\n# Release\n';
    const zipOf = (paths: [string, string][]) => {
      const fd = new FormData();
      fd.append('file', new File([createZip(paths.map(([path, data]) => ({ path, data })))], 'release-announcement.zip', { type: 'application/zip' }));
      for (const [k, v] of Object.entries({ version: '1.0.0', scope: 'global', category: 'Docs', framework: 'General', technology: 'Git', use_case: 'Release', clients: 'claude,codex' })) fd.append(k, v);
      return fd;
    };
    const mac = (await call('dana', 'POST', '/api/submissions', zipOf([
      ['release-announcement/SKILL.md', md],
      ['release-announcement/.DS_Store', 'x'],
      ['__MACOSX/release-announcement/._SKILL.md', 'x'],
      ['__MACOSX/._release-announcement', 'x'],
    ]))) as Submission;
    expect(mac.skill_name).toBe('release-announcement');
    expect(mac.files.map((f) => f.path)).toEqual(['SKILL.md']);

    db.reset();
    const flat = (await call('dana', 'POST', '/api/submissions', zipOf([['SKILL.md', md]]))) as Submission;
    expect(flat.files.map((f) => f.path)).toEqual(['SKILL.md']);

    const two = await fail(call('dana', 'POST', '/api/submissions', zipOf([['a/SKILL.md', md], ['b/SKILL.md', md]])));
    expect(two.detail).toContain('found: a/, b/');
  });

  it('downloads a skill as a ZIP with its folder', async () => {
    const res = await call('alice', 'GET', '/api/skills/sql-style-guide/download');
    expect(res).toBeInstanceOf(BinaryBody);
    const zip = res as BinaryBody;
    expect(zip.filename).toBe('sql-style-guide-1.0.0.zip');
    expect((await readZip(zip.blob)).map((e) => e.path).sort()).toEqual(['sql-style-guide/SKILL.md', 'sql-style-guide/references/examples.md']);
  });

  it('refuses disallowed file types and archives over the limits', async () => {
    const md = '---\nname: limits-skill\ndescription: Checks archive limits for uploads. Use when testing the upload limits.\n---\n\n# Limits\n';
    const zipOf = (entries: [string, string | Uint8Array][]) => {
      const fd = new FormData();
      fd.append('file', new File([createZip(entries.map(([path, data]) => ({ path, data })))], 'limits.zip', { type: 'application/zip' }));
      for (const [k, v] of Object.entries({ version: '1.0.0', scope: 'global', category: 'Docs', framework: 'General', technology: 'Git', use_case: 'Test', clients: 'claude' })) fd.append(k, v);
      return fd;
    };
    const exe = await fail(call('dana', 'POST', '/api/submissions', zipOf([['limits-skill/SKILL.md', md], ['limits-skill/tool.exe', 'MZ']])));
    expect(exe.detail).toContain('File type not allowed');
    const many = await fail(call('dana', 'POST', '/api/submissions', zipOf([['limits-skill/SKILL.md', md], ...Array.from({ length: 200 }, (_, i) => [`limits-skill/r/${i}.md`, 'x'] as [string, string])])));
    expect(many.detail).toContain('more than 200 files');
    const big = await fail(call('dana', 'POST', '/api/submissions', zipOf([['limits-skill/SKILL.md', md], ['limits-skill/big.txt', new Uint8Array(2 * 1024 * 1024 + 1)]])));
    expect(big.detail).toContain('larger than 2 MB');
  });

  describe('with GitHub sync', () => {
    const pr = {
      number: 7,
      url: 'https://github.com/o/r/pull/7',
      branch: 'submit/force-push-deploy-v1.0.1-abc123',
    };
    beforeEach(() => {
      vi.spyOn(github, 'enabled').mockReturnValue(true);
      vi.spyOn(github, 'listSubmissionPullRequests').mockResolvedValue([]);
      vi.spyOn(github, 'listPublishedSkills').mockResolvedValue({ head: 'h', skills: [] });
      vi.spyOn(github, 'mainHead').mockResolvedValue('h');
      vi.spyOn(github, 'listComments').mockResolvedValue([]);
      // Roles now always come from team.json in GitHub mode: the fixture users by default.
      vi.spyOn(github, 'team').mockResolvedValue({ leads: ['bob'], members: ['alice', 'dana'] });
    });
    afterEach(() => vi.restoreAllMocks());

    it('opens a pull request on submit and merges it on approval', async () => {
      const open = vi.spyOn(github, 'openSubmission').mockResolvedValue(pr);
      const merge = vi.spyOn(github, 'publish').mockResolvedValue('f'.repeat(40));
      const created = (await call(
        'dana',
        'POST',
        '/api/submissions',
        upload('force-push-deploy-1.0.0.zip', { version: '1.0.1' }),
      )) as Submission;
      expect(created.github).toEqual(pr);
      expect(Object.keys(open.mock.calls[0][1])).toEqual(['SKILL.md']);
      const res = (await call('bob', 'POST', `/api/submissions/${created.id}/approve`, {
        comment: 'ok',
      })) as Submission;
      expect(res.status).toBe('published');
      expect(merge.mock.calls[0][2]).toMatchObject({
        skill: 'force-push-deploy',
        version: '1.0.1',
        submitted_by: 'dana',
        approved_by: 'bob',
      });
      expect(res.approvals[0].commit_sha).toBe('f'.repeat(40));
    });

    it('stores nothing when the pull request cannot be opened', async () => {
      vi.spyOn(github, 'openSubmission').mockRejectedValue(
        new GitHubError('GitHub POST /pulls failed: 401'),
      );
      const before = ((await call('dana', 'GET', '/api/submissions?scope=mine')) as Submission[])
        .length;
      const err = await fail(
        call(
          'dana',
          'POST',
          '/api/submissions',
          upload('force-push-deploy-1.0.0.zip', { version: '1.0.1' }),
        ),
      );
      expect(err.status).toBe(502);
      expect(
        (await call('dana', 'GET', '/api/submissions?scope=mine')) as Submission[],
      ).toHaveLength(before);
    });

    it('marks the submission publish_failed when the merge fails, and retries', async () => {
      vi.spyOn(github, 'openSubmission').mockResolvedValue(pr);
      const merge = vi
        .spyOn(github, 'publish')
        .mockRejectedValueOnce(new GitHubError('merge conflict'))
        .mockResolvedValue('a'.repeat(40));
      const created = (await call(
        'dana',
        'POST',
        '/api/submissions',
        upload('force-push-deploy-1.0.0.zip', { version: '1.0.1' }),
      )) as Submission;
      const failed = (await call('bob', 'POST', `/api/submissions/${created.id}/approve`, {
        comment: '',
      })) as Submission;
      expect(failed.status).toBe('publish_failed');
      expect(failed.publish_error).toBe('merge conflict');
      const retried = (await call(
        'bob',
        'POST',
        `/api/submissions/${created.id}/retry-publish`,
      )) as Submission;
      expect(retried.status).toBe('published');
      expect(merge).toHaveBeenCalledTimes(2);
    });

    it('serves the team from team.json: leads review, members submit', async () => {
      vi.spyOn(github, 'team').mockResolvedValue({
        leads: ['IdoCoding1'],
        members: ['dana-gh', 'idocoding1'],
      });
      const users = (await call(null, 'GET', '/api/users')) as { username: string; role: string }[];
      expect(users.map((u) => [u.username, u.role])).toEqual([
        ['IdoCoding1', 'team_lead'],
        ['dana-gh', 'employee'],
      ]);
    });

    it('lets a Team Lead approve their own submission', async () => {
      vi.spyOn(github, 'openSubmission').mockResolvedValue(pr);
      const merge = vi.spyOn(github, 'publish').mockResolvedValue('c'.repeat(40));
      vi.spyOn(github, 'team').mockResolvedValue({ leads: ['lead'], members: ['dev'] });
      await call(null, 'GET', '/api/users');
      const own = (await call(
        'lead',
        'POST',
        '/api/submissions',
        upload('force-push-deploy-1.0.0.zip', { version: '1.0.1' }),
      )) as Submission;
      const res = (await call('lead', 'POST', `/api/submissions/${own.id}/approve`, {
        comment: '',
      })) as Submission;
      expect(res.status).toBe('published');
      expect(merge.mock.calls[0][3]).toBe('lead');
    });

    it('still keeps employees from reviewing', async () => {
      vi.spyOn(github, 'openSubmission').mockResolvedValue(pr);
      vi.spyOn(github, 'team').mockResolvedValue({ leads: ['lead'], members: ['dev'] });
      await call(null, 'GET', '/api/users');
      const own = (await call(
        'dev',
        'POST',
        '/api/submissions',
        upload('force-push-deploy-1.0.0.zip', { version: '1.0.1' }),
      )) as Submission;
      expect(
        (await fail(call('dev', 'POST', `/api/submissions/${own.id}/approve`, { comment: '' })))
          .status,
      ).toBe(403);
    });

    const remote = (over: Partial<RemoteSubmission> = {}): RemoteSubmission => ({
      pr: {
        number: 12,
        url: 'https://github.com/o/r/pull/12',
        branch: 'submit/angular-signals-migration-v1.0.0-29ac71',
      },
      author: 'lead',
      createdAt: '2026-11-16T07:06:00Z',
      name: 'angular-signals-migration',
      version: '1.0.0',
      files: {
        'SKILL.md':
          '---\nname: angular-signals-migration\ndescription: Migrates components to signals step by step. Use when the user asks to convert a component to signals.\n---\n\n# Body\n',
      },
      metadata: {
        scope: 'project',
        project: 'El Al',
        category: 'Frontend',
        framework: 'Angular',
        technology: 'TypeScript',
        use_case: 'Refactoring',
        tags: ['signals'],
        clients: ['claude', 'codex'],
      },
      approval: null,
      state: 'open',
      closedAt: null,
      mergeSha: null,
      rejection: null,
      ...over,
    });

    it('shows open submission PRs from GitHub after a reload, once each', async () => {
      vi.spyOn(github, 'team').mockResolvedValue({ leads: ['lead'], members: [] });
      vi.mocked(github.listSubmissionPullRequests).mockResolvedValue([remote()]);
      await call(null, 'GET', '/api/users');
      const pending = (await call('lead', 'GET', '/api/approvals/pending')) as Submission[];
      const fromPr = pending.filter((x) => x.github?.number === 12);
      expect(fromPr).toHaveLength(1);
      expect(fromPr[0]).toMatchObject({
        skill_name: 'angular-signals-migration',
        status: 'pending',
        metadata: { project: 'El Al' },
      });
      expect(fromPr[0].submitter.username).toBe('lead');
      const again = (await call('lead', 'GET', '/api/approvals/pending')) as Submission[];
      expect(again.filter((x) => x.github?.number === 12)).toHaveLength(1);
    });

    it('approving a PR read from GitHub merges it', async () => {
      vi.spyOn(github, 'team').mockResolvedValue({ leads: ['lead'], members: [] });
      vi.mocked(github.listSubmissionPullRequests).mockResolvedValue([remote()]);
      const merge = vi.spyOn(github, 'publish').mockResolvedValue('d'.repeat(40));
      await call(null, 'GET', '/api/users');
      const [sub] = ((await call('lead', 'GET', '/api/approvals/pending')) as Submission[]).filter(
        (x) => x.github?.number === 12,
      );
      const res = (await call('lead', 'POST', `/api/submissions/${sub.id}/approve`, {
        comment: '',
      })) as Submission;
      expect(res.status).toBe('published');
      expect(merge.mock.calls[0][1]).toEqual(remote().pr);
    });

    it('does not approve when a comment is open or cannot be read; bots do not count', async () => {
      vi.spyOn(github, 'team').mockResolvedValue({ leads: ['lead'], members: [] });
      vi.mocked(github.listSubmissionPullRequests).mockResolvedValue([remote()]);
      const merge = vi.spyOn(github, 'publish').mockResolvedValue('d'.repeat(40));
      const pending = (await call('lead', 'GET', '/api/approvals/pending')) as Submission[];
      const { id } = pending.find((x) => x.github?.number === 12)!;
      const approve = () => call('lead', 'POST', `/api/submissions/${id}/approve`, { comment: '' });
      const c = { id: 5, nodeId: 'n', login: 'x', bot: false, body: 'hi', replyTo: null, resolved: false, createdAt: '2026-12-01T00:00:00Z', url: 'u' };
      vi.mocked(github.listComments).mockResolvedValueOnce([c]);
      expect((await fail(approve())).detail).toContain('1 still open');
      vi.mocked(github.listComments).mockRejectedValueOnce(new GitHubError('down'));
      expect((await fail(approve())).status).toBe(502);
      expect(merge).not.toHaveBeenCalled();
      vi.mocked(github.listComments).mockResolvedValueOnce([{ ...c, bot: true }]);
      expect(((await approve()) as Submission).status).toBe('published');
    });

    it('marks a PR with an approval record as approved-but-not-merged, ready to retry', async () => {
      vi.spyOn(github, 'team').mockResolvedValue({ leads: ['lead'], members: [] });
      vi.mocked(github.listSubmissionPullRequests).mockResolvedValue([
        remote({ approval: { approved_by: 'lead', comment: 'ok' } }),
      ]);
      vi.spyOn(github, 'publish').mockResolvedValue('e'.repeat(40));
      await call(null, 'GET', '/api/users');
      const [sub] = ((await call('lead', 'GET', '/api/approvals/pending')) as Submission[]).filter(
        (x) => x.github?.number === 12,
      );
      expect(sub.status).toBe('publish_failed');
      const res = (await call(
        'lead',
        'POST',
        `/api/submissions/${sub.id}/retry-publish`,
      )) as Submission;
      expect(res.status).toBe('published');
    });

    it('refuses a new upload when a PR for that skill is already open', async () => {
      vi.spyOn(github, 'team').mockResolvedValue({ leads: ['lead'], members: [] });
      vi.mocked(github.listSubmissionPullRequests).mockResolvedValue([
        remote({
          name: 'force-push-deploy',
          version: '1.0.1',
          pr: { number: 13, url: 'u', branch: 'submit/force-push-deploy-v1.0.1-aaaaaa' },
        }),
      ]);
      const open = vi.spyOn(github, 'openSubmission');
      await call(null, 'GET', '/api/users');
      const err = await fail(
        call(
          'lead',
          'POST',
          '/api/submissions',
          upload('force-push-deploy-1.0.0.zip', { version: '1.0.1' }),
        ),
      );
      expect(err.status).toBe(409);
      expect(open).not.toHaveBeenCalled();
    });

    it('shows the catalog from main and nothing from the demo data', async () => {
      vi.spyOn(github, 'team').mockResolvedValue({
        leads: ['lead'],
        members: ['dev'],
        projects: [{ name: 'El Al', description: null }],
      });
      vi.mocked(github.listPublishedSkills).mockResolvedValue({
        head: 'mainsha',
        skills: [
          {
            name: 'scss-style-review',
            files: {
              'SKILL.md':
                '---\nname: scss-style-review\ndescription: Reviews SCSS for tokens and RTL. Use when the user asks for a style review.\n---\n\n# SCSS\n',
            },
            metadata: {
              version: '1.0.0',
              scope: 'global',
              category: 'Frontend',
              framework: 'Angular',
              technology: 'SCSS',
              use_case: 'Code Review',
              tags: ['scss'],
              clients: ['claude', 'codex'],
              owner: 'dev',
            },
            approvals: [{ version: '1.0.0', content_hash: 'sha256:abc', approved_by: 'lead' }],
            commit: { sha: 'c1', date: '2026-11-16T07:20:51Z' },
          },
        ],
      });
      const fresh = new MockDb();
      const ask = (u: string | null, m: string, url: string) => {
        const x = new URL(url, 'http://mock');
        return fresh.handle({
          method: m,
          path: x.pathname,
          query: x.searchParams,
          body: null,
          username: u,
        });
      };
      await ask(null, 'GET', '/api/users');
      const skills = (await ask('dev', 'GET', '/api/skills')) as SkillSummary[];
      expect(skills.map((x) => [x.name, x.version, x.content_hash, x.commit_sha])).toEqual([
        ['scss-style-review', '1.0.0', 'sha256:abc', 'c1'],
      ]);
      const projects = (await ask('dev', 'GET', '/api/projects')) as { name: string }[];
      expect(projects.map((x) => x.name)).toEqual(['El Al']);
      const stats = (await ask('dev', 'GET', '/api/stats')) as Stats;
      expect(stats.published_skills).toBe(1);
      expect(stats.head_commit).toBe('mainsha');
    });

    it('turns merged PRs into published and closed ones into rejected, with the reviewer', async () => {
      vi.spyOn(github, 'team').mockResolvedValue({ leads: ['lead'], members: ['dev'] });
      vi.mocked(github.listSubmissionPullRequests).mockResolvedValue([
        remote({
          state: 'merged',
          closedAt: '2026-11-16T08:00:00Z',
          mergeSha: 'm1',
          approval: { approved_by: 'lead', comment: 'ok' },
          author: 'dev',
        }),
        remote({
          pr: { number: 20, url: 'u', branch: 'submit/x-v1.0.0-bbbbbb' },
          name: 'x',
          state: 'closed',
          closedAt: '2026-11-16T09:00:00Z',
          rejection: { by: 'lead', comment: 'Too vague' },
          author: 'dev',
        }),
      ]);
      const fresh = new MockDb();
      const ask = (u: string | null, m: string, url: string) => {
        const x = new URL(url, 'http://mock');
        return fresh.handle({
          method: m,
          path: x.pathname,
          query: x.searchParams,
          body: null,
          username: u,
        });
      };
      await ask(null, 'GET', '/api/users');
      const mine = (await ask('dev', 'GET', '/api/submissions?scope=mine')) as Submission[];
      expect(mine.map((x) => [x.github?.number, x.status])).toEqual([
        [20, 'rejected'],
        [12, 'published'],
      ]);
      const rejected = mine.find((x) => x.status === 'rejected')!;
      expect(rejected.approvals[0]).toMatchObject({
        decision: 'rejected',
        comment: 'Too vague',
        reviewer: { username: 'lead' },
      });
      const published = mine.find((x) => x.status === 'published')!;
      expect(published.approvals[0]).toMatchObject({
        decision: 'approved',
        commit_sha: 'm1',
        reviewer: { username: 'lead' },
      });
      const audit = (await ask('dev', 'GET', '/api/audit')) as { action: string }[];
      expect(audit.map((e) => e.action).sort()).toEqual([
        'skill.published',
        'submission.created',
        'submission.created',
        'submission.rejected',
      ]);
    });

    it("shows employees only their own submissions, and leads everyone's", async () => {
      vi.spyOn(github, 'team').mockResolvedValue({ leads: ['lead'], members: ['dev', 'other'] });
      vi.mocked(github.listSubmissionPullRequests).mockResolvedValue([
        remote({ author: 'dev' }),
        remote({
          pr: { number: 21, url: 'u', branch: 'submit/y-v1.0.0-cccccc' },
          name: 'y',
          author: 'other',
        }),
      ]);
      const fresh = new MockDb();
      const ask = (u: string | null, m: string, url: string) => {
        const x = new URL(url, 'http://mock');
        return fresh.handle({
          method: m,
          path: x.pathname,
          query: x.searchParams,
          body: null,
          username: u,
        });
      };
      await ask(null, 'GET', '/api/users');
      expect(
        ((await ask('dev', 'GET', '/api/submissions?scope=mine')) as Submission[]).map(
          (x) => x.github?.number,
        ),
      ).toEqual([12]);
      const other = ((await ask('other', 'GET', '/api/submissions?scope=mine')) as Submission[])[0];
      expect((await fail(ask('dev', 'GET', `/api/submissions/${other.id}`))).status).toBe(403);
      expect(
        ((await ask('lead', 'GET', '/api/submissions?scope=all')) as Submission[])
          .map((x) => x.github?.number)
          .sort(),
      ).toEqual([12, 21]);
      expect((await ask('lead', 'GET', '/api/approvals/pending')) as Submission[]).toHaveLength(2);
    });

    it('uses the PR number as the submission id', async () => {
      vi.mocked(github.listSubmissionPullRequests).mockResolvedValue([remote({ pr: { number: 42, url: 'u', branch: 'submit/angular-signals-migration-v1.0.0-29ac71' } })]);
      const pending = (await call('bob', 'GET', '/api/approvals/pending')) as Submission[];
      expect(pending.find((x) => x.github?.number === 42)?.id).toBe(42);
    });

    it('does not re-read PRs it already knows in the same state', async () => {
      const list = vi.mocked(github.listSubmissionPullRequests).mockResolvedValue([remote({ pr: { number: 43, url: 'u', branch: 'submit/x-v1.0.0-dddddd' } })]);
      await call('bob', 'GET', '/api/approvals/pending');
      await call('bob', 'GET', '/api/approvals/pending'); // second sync: #43 is now known
      const needsDetail = list.mock.calls.at(-1)![0]!;
      expect(needsDetail(43, 'open')).toBe(false);
      expect(needsDetail(43, 'merged')).toBe(true);
      expect(needsDetail(99, 'open')).toBe(true);
    });

    it('reports a missing team.json', async () => {
      vi.spyOn(github, 'team').mockRejectedValue(new GitHubError('team.json was not found', 404));
      const err = await fail(call(null, 'GET', '/api/users'));
      expect(err.status).toBe(502);
      expect(err.detail).toContain('team.json');
    });

    it('closes the pull request on rejection', async () => {
      vi.spyOn(github, 'openSubmission').mockResolvedValue(pr);
      const close = vi.spyOn(github, 'reject').mockResolvedValue();
      const created = (await call(
        'dana',
        'POST',
        '/api/submissions',
        upload('force-push-deploy-1.0.0.zip', { version: '1.0.1' }),
      )) as Submission;
      const res = (await call('bob', 'POST', `/api/submissions/${created.id}/reject`, {
        comment: 'Unsafe',
      })) as Submission;
      expect(res.status).toBe('rejected');
      expect(close).toHaveBeenCalledWith(pr, 'bob', 'Unsafe');
    });
  });
});

describe('MockDb stars (no GitHub)', () => {
  beforeEach(() => db.reset());
  const detail = (user: string, name: string) =>
    call(user, 'GET', `/api/skills/${name}`) as Promise<SkillDetail>;
  const star = (user: string, name: string, on = true) =>
    call(user, on ? 'PUT' : 'DELETE', `/api/skills/${name}/star`) as Promise<StarState>;

  it('starts every skill at 0 stars, not starred', async () => {
    const list = (await call('alice', 'GET', '/api/skills')) as SkillSummary[];
    expect(list.every((s) => s.stars === 0)).toBe(true);
    expect(await detail('alice', 'sql-style-guide')).toMatchObject({ stars: 0, starred: false });
  });

  it('counts one star per person, and shows each person their own', async () => {
    expect(await star('alice', 'sql-style-guide')).toEqual({ stars: 1, starred: true });
    expect(await star('alice', 'sql-style-guide')).toEqual({ stars: 1, starred: true }); // twice = once
    expect(await star('bob', 'sql-style-guide')).toEqual({ stars: 2, starred: true });
    expect(await detail('alice', 'sql-style-guide')).toMatchObject({ stars: 2, starred: true });
    expect(await detail('dana', 'sql-style-guide')).toMatchObject({ stars: 2, starred: false });
    const list = (await call('dana', 'GET', '/api/skills')) as SkillSummary[];
    expect(list.find((s) => s.name === 'sql-style-guide')!.stars).toBe(2);
  });

  it('unstars, and unstarring without a star changes nothing', async () => {
    await star('alice', 'sql-style-guide');
    await star('bob', 'sql-style-guide');
    expect(await star('alice', 'sql-style-guide', false)).toEqual({ stars: 1, starred: false });
    expect(await star('alice', 'sql-style-guide', false)).toEqual({ stars: 1, starred: false });
    expect(await star('dana', 'react-code-review', false)).toEqual({ stars: 0, starred: false });
  });

  it('sorts Explore by most starred, then by name', async () => {
    await star('alice', 'react-code-review');
    await star('bob', 'react-code-review');
    await star('alice', 'sql-style-guide');
    const list = (await call('alice', 'GET', '/api/skills?sort=stars')) as SkillSummary[];
    expect(list.slice(0, 2).map((s) => s.name)).toEqual(['react-code-review', 'sql-style-guide']);
    const rest = list.slice(2).map((s) => s.name);
    expect(rest).toEqual([...rest].sort());
  });

  it('sorts by most recently published', async () => {
    const list = (await call('alice', 'GET', '/api/skills?sort=recent')) as SkillSummary[];
    const dates = list.map((s) => s.published_at);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('refuses unknown skills, bad names and anonymous callers', async () => {
    expect((await fail(star('alice', 'no-such-skill'))).status).toBe(404);
    expect((await fail(star('alice', '..%2Fx'))).status).toBe(404);
    expect((await fail(call(null, 'PUT', '/api/skills/sql-style-guide/star'))).status).toBe(401);
  });
});
