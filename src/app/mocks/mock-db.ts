import { Approval, AuditEvent, Client, Facets, FileEntry, Project, SkillDetail, SkillScope, SkillSummary, StarState, StoredSkill, Stats, SubmissionComment, SubmissionCompare, SubmissionDetail, User } from '../core/models';
import { github, GitHubClient, PublishedSkill, PullRequestComment, REJECTION_COMMENT, RemoteSubmission, StarIssue, TeamConfig } from '../core/github';
import { openThreadCount, toThreads } from '../core/comment-threads';
import { createZip } from '../core/zip-writer';
import type { MockFixtures, ProjectDef } from './fixtures';
import { analyzeCompatibility, isValidSkillName, splitFrontmatter, validateSkillFiles } from './skill-format';
import { readZip, sha256Hex, ZipError } from './zip';

const scopeLabel = (s: SkillScope) => (s === 'global' ? 'Global' : 'Project-specific');

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
    readonly errors: unknown[] | null = null,
  ) {
    super(detail);
  }
}

export interface MockRequest {
  method: string;
  /** Path after the API base, e.g. `/api/skills/react-code-review`. */
  path: string;
  query: URLSearchParams;
  body: unknown;
  username: string | null;
  /** Server: the signed-in user's GitHub client, so their submission PR is authored by them. */
  gh?: GitHubClient;
}

/** A plain-text body (file contents); everything else is returned as JSON. */
export class TextBody {
  constructor(readonly text: string) {}
}

/** A binary file to download (a skill packaged as a ZIP). */
export class BinaryBody {
  constructor(
    readonly blob: Blob,
    readonly filename: string,
  ) {}
}

/** The same person, whatever the case of their GitHub login (user ids change when team.json reloads). */
const same = (a: User, b: User) => a.username.toLowerCase() === b.username.toLowerCase();

/** GitHub state of a submission, to tell whether a PR changed since it was read. */
const remoteState = (x: SubmissionDetail) => (x.status === 'published' ? 'merged' : x.status === 'rejected' ? 'closed' : 'open');

/** Seconds a team.json read is reused before it is read again. */
const TEAM_TTL_MS = 60_000;

/** Files the OS adds to archives; never part of a skill. */
const isOsJunk = (path: string): boolean => {
  const parts = path.split('/');
  const name = parts.at(-1) ?? '';
  return parts.includes('__MACOSX') || name === '.DS_Store' || name.startsWith('._') || name === 'Thumbs.db' || name === 'desktop.ini';
};

const OPEN_STATUSES = ['pending', 'approved', 'publish_failed'];

const MAX_COMMENT_CHARS = 10_000;

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** docs/metadata-format.md: 200 files, 2 MB per file, 20 MB unpacked. */
const ZIP_LIMITS = { maxFiles: 200, maxFileBytes: 2 * 1024 * 1024, maxTotalBytes: 20 * 1024 * 1024 };

/** File types a skill may contain: instructions, references, data and scripts as text. */
const ALLOWED_EXTENSIONS = new Set([
  'md', 'markdown', 'txt', 'json', 'yaml', 'yml', 'toml', 'csv', 'tsv', 'xml', 'html', 'css', 'svg', 'sql', 'ini', 'cfg', 'conf',
  'py', 'sh', 'bash', 'ps1', 'js', 'mjs', 'cjs', 'ts', 'rb', 'go', 'java', 'kt', 'cs', 'php', 'rs', 'swift', 'r', 'lua', 'pl',
]);
const allowedFile = (path: string) => {
  const name = path.split('/').at(-1) ?? '';
  const dot = name.lastIndexOf('.');
  return dot > 0 && ALLOWED_EXTENSIONS.has(name.slice(dot + 1).toLowerCase());
};

const clone = <T>(v: T): T => structuredClone(v);

const now = () => new Date().toISOString();

const randomHex = (len: number) =>
  [...crypto.getRandomValues(new Uint8Array(len / 2))].map((b) => b.toString(16).padStart(2, '0')).join('');

function semver(v: string): number[] {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v);
  if (!m) throw new ApiError(422, 'Invalid marketplace metadata', [{ field: 'version', message: 'Version must be MAJOR.MINOR.PATCH, e.g. 1.0.0' }]);
  return m.slice(1).map(Number);
}

const cmpSemver = (a: string, b: string) => {
  const [x, y] = [semver(a), semver(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
};

interface State {
  projects: ProjectDef[];
  users: User[];
  skills: Record<string, StoredSkill[]>;
  skillFiles: Record<string, Record<string, string>>;
  submissions: SubmissionDetail[];
  submissionFiles: Record<string, Record<string, string>>;
  audit: AuditEvent[];
  headCommit: string;
}

/** Ids of team users from team.json start here, so they never clash with the fixture users. */
const TEAM_USER_ID_BASE = 1000;

export class MockDb {
  private s!: State;
  /** Loaded from team.json when GitHub sync is on; null in demo mode. */
  private team: TeamConfig | null = null;
  /** Last read of open submission PRs (GitHub mode), so lists survive a page reload. */
  private syncing: Promise<void> | null = null;
  private syncedAt = 0;

  /** Reads GitHub and opens submissions (browser: the signed-in user; server: the GitHub App). */
  private readonly gh: GitHubClient;
  /** Merges and closes PRs (server: the GitHub App, so the ruleset can require approvals). */
  private readonly appGh: GitHubClient;
  private teamReadAt = 0;
  /** GitHub mode: each skill's star tracking issue and count, re-read every starsTtlMs. */
  private starIssues = new Map<string, StarIssue>();
  private starsReadAt = 0;
  private starsSyncing: Promise<void> | null = null;
  /** Demo mode (no GitHub): who starred what, in memory. */
  private localStars = new Map<string, Set<string>>();
  /** Demo mode (no GitHub): comments by submission id, in memory. */
  private localComments = new Map<number, SubmissionComment[]>();
  /** How long a read of the star counts is reused. */
  static starsTtlMs = 30_000;

  /** Starts empty: the app shows only what GitHub holds. Tests pass the demo fixtures in. */
  constructor(
    private readonly seed: MockFixtures | null = null,
    deps: { gh?: GitHubClient; appGh?: GitHubClient } = {},
  ) {
    this.gh = deps.gh ?? github;
    this.appGh = deps.appGh ?? this.gh;
    this.reset();
  }

  reset(): void {
    const f = this.seed;
    this.s = clone({
      projects: f?.projects ?? [],
      users: f?.users ?? [],
      skills: f?.skills ?? {},
      skillFiles: f?.skillFiles ?? {},
      submissions: f?.submissions ?? [],
      submissionFiles: f?.submissionFiles ?? {},
      audit: f?.audit ?? [],
      headCommit: f?.headCommit ?? '',
    });
    this.team = null;
    this.teamReadAt = 0;
    this.outsiders?.clear();
    this.syncing = null;
    this.syncedAt = 0;
    this.starIssues.clear();
    this.starsReadAt = 0;
    this.starsSyncing = null;
    this.localStars.clear();
    this.localComments.clear();
  }

  /** Seconds between re-reads of the open pull requests. */
  static syncIntervalMs = 10_000;

  /**
   * With GitHub sync, the open submission PRs are the source of truth: any PR this browser does
   * not know yet (after a reload, or opened by a teammate) becomes a submission here.
   */
  private async syncFromGitHub(force = false): Promise<void> {
    if (!this.gh.enabled()) return;
    if (!force && Date.now() - this.syncedAt < MockDb.syncIntervalMs) return;
    this.syncing ??= (async () => {
      const byNumber = new Map(this.s.submissions.filter((x) => x.github).map((x) => [x.github!.number, x]));
      // Only PRs that are new, or whose state changed since they were read, are read in full.
      const needsDetail = (n: number, state: RemoteSubmission['state']) => {
        const known = byNumber.get(n);
        return !known || remoteState(known) !== state;
      };
      let head: string;
      let remote: RemoteSubmission[];
      try {
        [head, remote] = await Promise.all([this.gh.mainHead(), this.gh.listSubmissionPullRequests(needsDetail)]);
        // The catalog is re-read only when main has a new commit.
        if (head !== this.s.headCommit) await this.loadCatalog(await this.gh.listPublishedSkills());
      } catch (e) {
        throw new ApiError(502, e instanceof Error ? e.message : String(e));
      }
      for (const r of remote.sort((a, b) => a.pr.number - b.pr.number)) {
        if (r.light) continue;
        const known = byNumber.get(r.pr.number);
        if (!known) await this.addRemoteSubmission(r);
        else this.applyRemoteState(known, r);
      }
      this.rebuildAudit();
      this.syncedAt = Date.now();
    })().finally(() => (this.syncing = null));
    await this.syncing;
  }

  /** Replaces the catalog with what main holds (the source of truth). */
  private async loadCatalog(published: { head: string; skills: PublishedSkill[] }): Promise<void> {
    const skills: Record<string, StoredSkill[]> = {};
    const skillFiles: Record<string, Record<string, string>> = {};
    for (const p of published.skills) {
      const m = p.metadata;
      const str = (k: string) => (typeof m[k] === 'string' ? (m[k] as string) : '');
      const list = (k: string) => (Array.isArray(m[k]) ? (m[k] as string[]) : []);
      const version = str('version') || '1.0.0';
      const entryFiles: FileEntry[] = [];
      for (const [path, text] of Object.entries(p.files).sort(([a], [b]) => (a < b ? -1 : 1))) {
        const bytes = new TextEncoder().encode(text);
        entryFiles.push({ path, size: bytes.length, sha256: await sha256Hex(bytes) });
      }
      const v = validateSkillFiles(p.files, p.name);
      const clients = list('clients').filter((c): c is Client => c === 'claude' || c === 'codex');
      const compatibility = analyzeCompatibility(Object.keys(p.files), v.fm, v.body, clients.length ? clients : ['claude', 'codex']);
      const current = p.approvals.find((a) => a['version'] === version) ?? p.approvals.at(-1) ?? null;
      const contentHash = typeof current?.['content_hash'] === 'string' ? (current['content_hash'] as string) : `sha256:${await sha256Hex(entryFiles.map((f) => `${f.path}\0${f.sha256}\n`).join(''))}`;
      const commitSha = p.commit?.sha ?? published.head;
      const publishedAt = p.commit?.date ?? String(current?.['approved_at'] ?? '');
      const scope = (str('scope') || 'project') as SkillScope;
      const { body } = splitFrontmatter(p.files['SKILL.md']);
      skills[p.name] = [
        {
          name: p.name,
          description: v.description ?? '',
          scope,
          project: scope === 'global' ? null : str('project') || null,
          category: str('category'),
          framework: str('framework'),
          technology: str('technology'),
          use_case: str('use_case'),
          tags: list('tags'),
          clients: clients.length ? clients : ['claude', 'codex'],
          version,
          status: 'approved',
          content_hash: contentHash,
          commit_sha: commitSha,
          published_at: publishedAt,
          portable: compatibility.portable,
          client_status: Object.fromEntries(Object.entries(compatibility.clients).map(([k, c]) => [k, c.status])),
          selected_version: version,
          skill_md: p.files['SKILL.md'],
          body,
          files: entryFiles,
          compatibility,
          owner: str('owner') || null,
          versions: [
            {
              version,
              content_hash: contentHash,
              commit_sha: commitSha,
              published_at: publishedAt,
              file_count: entryFiles.length,
              size_bytes: entryFiles.reduce((n, f) => n + f.size, 0),
              changelog: str('changelog') || null,
            },
          ],
          approval_history: [],
        },
      ];
      skillFiles[`${p.name}@${version}`] = p.files;
    }
    this.s.skills = skills;
    this.s.skillFiles = skillFiles;
    this.s.headCommit = published.head;
  }

  /** A PR merged or closed since this browser last looked (by a teammate, or on github.com). */
  private applyRemoteState(sub: SubmissionDetail, r: RemoteSubmission): void {
    if (r.state === 'open' || sub.status === 'published' || sub.status === 'rejected') return;
    if (r.state === 'merged') {
      sub.status = 'published';
      sub.publish_error = null;
    } else {
      sub.status = 'rejected';
      if (r.rejection && !sub.approvals.some((a) => a.decision === 'rejected')) this.addRemoteDecision(sub, r);
    }
    sub.updated_at = r.closedAt ?? sub.updated_at;
  }

  private addRemoteDecision(sub: SubmissionDetail, r: RemoteSubmission): void {
    const id = Math.max(0, ...this.s.submissions.flatMap((x) => x.approvals.map((a) => a.id))) + 1;
    if (r.state === 'closed' && r.rejection) {
      sub.approvals.push({ id, decision: 'rejected', comment: r.rejection.comment, content_hash: sub.content_hash, commit_sha: null, created_at: r.closedAt ?? sub.created_at, reviewer: clone(this.teamUser(r.rejection.by)) });
    } else if (r.approval) {
      sub.approvals.push({
        id,
        decision: 'approved',
        comment: String(r.approval['comment'] ?? ''),
        content_hash: sub.content_hash,
        commit_sha: r.mergeSha,
        created_at: String(r.approval['approved_at'] ?? r.closedAt ?? sub.created_at),
        reviewer: clone(this.teamUser(String(r.approval['approved_by'] ?? r.author))),
      });
    }
  }

  /** Activity feed from the pull requests: who submitted, published and rejected what, and when. */
  private rebuildAudit(): void {
    const events: Omit<AuditEvent, 'id'>[] = [];
    for (const x of this.s.submissions) {
      events.push({ action: 'submission.created', entity_type: 'submission', entity_id: String(x.id), details: { skill: x.skill_name, version: x.version }, created_at: x.created_at, actor: clone(x.submitter) });
      for (const a of x.approvals) {
        if (a.decision === 'rejected') {
          events.push({ action: 'submission.rejected', entity_type: 'submission', entity_id: String(x.id), details: { skill: x.skill_name, version: x.version, comment: a.comment }, created_at: a.created_at, actor: clone(a.reviewer) });
        } else if (x.status === 'published') {
          events.push({ action: 'skill.published', entity_type: 'skill', entity_id: x.skill_name, details: { version: x.version, commit_sha: a.commit_sha, submission_id: x.id }, created_at: x.updated_at, actor: clone(a.reviewer) });
        }
      }
    }
    this.s.audit = events.sort((a, b) => (a.created_at < b.created_at ? -1 : 1)).map((e, i) => ({ id: i + 1, ...e }));
  }

  /** A submission's id is its PR number, the same on every server instance (unless taken). */
  private idFor(prNumber: number | null): number {
    if (prNumber !== null && !this.s.submissions.some((x) => x.id === prNumber)) return prNumber;
    return Math.max(0, ...this.s.submissions.map((x) => x.id)) + 1;
  }

  /** People named by PRs but not in team.json (left the team, or never in it): shown, never signed in. */
  private readonly outsiders = new Map<string, User>();

  /** A PR author or reviewer as a User, for display only. Never added to the users who can sign in. */
  private teamUser(login: string): User {
    const found = this.s.users.find((u) => u.username.toLowerCase() === login.toLowerCase());
    if (found) return found;
    const key = login.toLowerCase();
    if (!this.outsiders.has(key)) {
      this.outsiders.set(key, { id: TEAM_USER_ID_BASE + 500 + this.outsiders.size, username: login, display_name: login, role: 'employee' });
    }
    return this.outsiders.get(key)!;
  }

  private async addRemoteSubmission(r: RemoteSubmission): Promise<void> {
    const entryFiles: FileEntry[] = [];
    for (const [path, text] of Object.entries(r.files).sort(([a], [b]) => (a < b ? -1 : 1))) {
      const bytes = new TextEncoder().encode(text);
      entryFiles.push({ path, size: bytes.length, sha256: await sha256Hex(bytes) });
    }
    const v = validateSkillFiles(r.files, r.name);
    const m = r.metadata;
    const str = (k: string) => (typeof m[k] === 'string' ? (m[k] as string) : '');
    const list = (k: string) => (Array.isArray(m[k]) ? (m[k] as string[]) : []);
    const scope = (str('scope') || 'project') as SkillScope;
    const clients = list('clients').filter((c): c is Client => c === 'claude' || c === 'codex');
    const submitter = this.teamUser(r.author);
    const id = this.idFor(r.pr.number);
    const contentHash = `sha256:${await sha256Hex(entryFiles.map((f) => `${f.path}\0${f.sha256}\n`).join(''))}`;
    const sub: SubmissionDetail = {
      id,
      skill_name: r.name,
      version: r.version,
      description: v.description ?? '',
      status: r.state === 'merged' ? 'published' : r.state === 'closed' ? 'rejected' : r.approval ? 'publish_failed' : 'pending',
      content_hash: contentHash,
      original_filename: `pull request #${r.pr.number}`,
      is_update: !!this.latest(r.name),
      metadata: {
        version: r.version,
        scope,
        project: scope === 'global' ? null : str('project') || null,
        category: str('category'),
        framework: str('framework'),
        technology: str('technology'),
        use_case: str('use_case'),
        tags: list('tags'),
        clients: clients.length ? clients : ['claude', 'codex'],
        changelog: str('changelog') || null,
      },
      validation: v.checks,
      compatibility: analyzeCompatibility(Object.keys(r.files), v.fm, v.body, clients.length ? clients : ['claude', 'codex']),
      files: entryFiles,
      publish_error: r.state === 'open' && r.approval ? 'Approved earlier, but the merge did not complete. Retry to publish.' : null,
      github: r.pr,
      created_at: r.createdAt,
      updated_at: r.closedAt ?? r.createdAt,
      submitter: clone(submitter),
      approvals: [],
      skill_md: r.files['SKILL.md'] ?? '',
    };
    this.addRemoteDecision(sub, r);
    this.s.submissions.push(sub);
    this.s.submissionFiles[String(id)] = r.files;
  }

  /** Demo users, or with GitHub sync the people in team.json (leads review, members submit). */
  private async users(): Promise<User[]> {
    if (!this.gh.enabled()) return clone(this.s.users);
    const age = Date.now() - this.teamReadAt; // negative if the clock moved back: treat as stale
    if (!this.team || age > TEAM_TTL_MS || age < 0) {
      try {
        this.team = await this.gh.team();
        this.teamReadAt = Date.now();
      } catch (e) {
        throw new ApiError(502, e instanceof Error ? e.message : String(e));
      }
      const lower = new Set(this.team.leads.map((l) => l.toLowerCase()));
      const people = [
        ...this.team.leads.map((username) => ({ username, role: 'team_lead' as const })),
        ...this.team.members.filter((m) => !lower.has(m.toLowerCase())).map((username) => ({ username, role: 'employee' as const })),
      ];
      this.s.users = people.map((p, i) => ({ id: TEAM_USER_ID_BASE + i, username: p.username, display_name: p.username, role: p.role }));
      this.s.projects = clone(this.team.projects ?? []);
    }
    return clone(this.s.users);
  }

  /** Route a request. Returns the response body or throws ApiError. */
  async handle(req: MockRequest): Promise<unknown> {
    const { method, path } = req;
    const seg = path.replace(/^\/api\/?/, '').split('/').map(decodeURIComponent);
    const get = method === 'GET';
    const post = method === 'POST';
    // Roles come from team.json: load (or refresh) it before any request that names a user.
    if (this.gh.enabled() && path !== '/api/health') await this.users();

    if (get && path === '/api/health') return { status: 'ok', skills_repo: this.gh.enabled() ? this.gh.repoUrl() : '(not signed in)' };
    if (get && path === '/api/users') return this.users();
    if (get && path === '/api/projects') {
      await this.syncFromGitHub();
      return this.projects();
    }
    if (get && path === '/api/me') return this.currentUser(req);
    if (get && path === '/api/facets') {
      await this.syncFromGitHub();
      return this.facets();
    }
    if (get && path === '/api/stats') {
      await this.syncFromGitHub();
      return this.stats(this.currentUser(req));
    }
    if (get && path === '/api/audit') await this.syncFromGitHub();
    if (get && path === '/api/audit') return clone(this.s.audit.slice().reverse().slice(0, Number(req.query.get('limit') ?? 100)));

    if (seg[0] === 'skills') {
      await this.syncFromGitHub();
      await this.syncStars();
      if (get && seg.length === 1) return this.searchSkills(req.query);
      if (get && seg.length === 2) return this.withStars(this.skillDetail(seg[1], req.query.get('version')), req);
      if ((method === 'PUT' || method === 'DELETE') && seg[2] === 'star' && seg.length === 3)
        return this.setStar(this.currentUser(req), seg[1], method === 'PUT', req.gh);
      if (get && seg[2] === 'files' && seg.length > 3) return this.skillFile(seg[1], seg.slice(3).join('/'), req.query.get('version'));
      if (get && seg[2] === 'download' && seg.length === 3) return this.download(seg[1], req.query.get('version'));
    }

    if (seg[0] === 'submissions') {
      const user = this.currentUser(req);
      // Lists and new uploads always see the latest PRs (a new upload must not duplicate one).
      await this.syncFromGitHub(seg.length === 1);
      if (post && seg.length === 1) return this.createSubmission(user, req.body, req.gh);
      if (get && seg.length === 1) return this.listSubmissions(user, req.query);
      const id = Number(seg[1]);
      if (get && seg.length === 2) return this.submissionDetail(user, id);
      if (get && seg[2] === 'files' && seg.length > 3) return this.submissionFile(user, id, seg.slice(3).join('/'));
      if (get && seg[2] === 'compare' && seg.length === 3) return this.compare(user, id);
      if (get && seg[2] === 'comments' && seg.length === 3) return this.listComments(user, id);
      if (post && seg[2] === 'comments' && seg.length === 3) return this.addComment(user, id, req.body as { body?: unknown; reply_to?: unknown } | null, req.gh);
      if ((method === 'PUT' || method === 'DELETE') && seg[2] === 'comments' && seg[4] === 'resolved' && seg.length === 5)
        return this.setResolved(user, id, Number(seg[3]), method === 'PUT', req.gh);
      if (post && seg[2] === 'approve') return this.approve(user, id, (req.body as { comment?: string } | null)?.comment ?? '');
      if (post && seg[2] === 'reject') return this.reject(user, id, (req.body as { comment?: string } | null)?.comment ?? '');
      if (post && seg[2] === 'retry-publish') return this.retryPublish(user, id);
    }

    if (get && path === '/api/approvals/pending') {
      this.requireLead(this.currentUser(req), 'Team Lead role required');
      await this.syncFromGitHub(true);
      return this.s.submissions.filter((x) => x.status === 'pending' || x.status === 'publish_failed').map((x) => this.subOut(x));
    }

    throw new ApiError(404, 'Not Found');
  }

  // ------------------------------------------------------------------ identity
  private currentUser(req: MockRequest): User {
    if (!req.username) throw new ApiError(401, 'Missing X-Demo-User header (demo identity)');
    // Only people currently in team.json (or the demo users) are users; a PR author is not.
    const u = this.s.users.find((x) => x.username.toLowerCase() === req.username!.toLowerCase());
    if (!u) throw new ApiError(401, `'${req.username}' is not on the team (team.json)`);
    return u;
  }

  private requireLead(user: User, message: string): void {
    if (user.role !== 'team_lead') throw new ApiError(403, message);
  }

  // ------------------------------------------------------------------ catalog
  private latest(name: string): StoredSkill | undefined {
    const versions = this.s.skills[name];
    return versions?.reduce((a, b) => (cmpSemver(a.version, b.version) >= 0 ? a : b));
  }

  private summary(d: StoredSkill): SkillSummary {
    return {
      name: d.name,
      description: d.description,
      scope: d.scope,
      project: d.project,
      category: d.category,
      framework: d.framework,
      technology: d.technology,
      use_case: d.use_case,
      tags: [...d.tags],
      clients: [...d.clients],
      version: d.version,
      status: 'approved',
      content_hash: d.content_hash,
      commit_sha: d.commit_sha,
      published_at: d.published_at,
      portable: d.compatibility.portable,
      client_status: Object.fromEntries(Object.entries(d.compatibility.clients).map(([k, c]) => [k, c.status])),
      stars: this.starCount(d.name),
    };
  }

  // ------------------------------------------------------------------ stars
  private starCount(name: string): number {
    return this.gh.enabled() ? (this.starIssues.get(name)?.count ?? 0) : (this.localStars.get(name)?.size ?? 0);
  }

  /** Re-reads every skill's star count from GitHub at most every starsTtlMs. Stars never break the catalog. */
  private async syncStars(force = false): Promise<void> {
    if (!this.gh.enabled()) return;
    const age = Date.now() - this.starsReadAt;
    if (!force && age >= 0 && age < MockDb.starsTtlMs) return;
    this.starsSyncing ??= (async () => {
      try {
        this.starIssues = new Map((await this.gh.listStarIssues()).map((x) => [x.name, x]));
        this.starsReadAt = Date.now();
      } catch (e) {
        // Keep the last counts (e.g. the GitHub App has no Issues permission yet); try again next time.
        console.warn('[stars] could not read star counts:', e instanceof Error ? e.message : e);
        this.starsReadAt = Date.now();
      }
    })().finally(() => (this.starsSyncing = null));
    await this.starsSyncing;
  }

  /** Adds the exact star count and whether the current user starred it (one GitHub call). */
  private async withStars(detail: SkillDetail, req: MockRequest): Promise<SkillDetail> {
    const me = req.username?.toLowerCase();
    if (!this.gh.enabled()) {
      const set = this.localStars.get(detail.name);
      return { ...detail, stars: set?.size ?? 0, starred: !!me && !!set?.has(me) };
    }
    const tracked = this.starIssues.get(detail.name);
    if (!tracked) return { ...detail, stars: 0, starred: false };
    try {
      const stars = await this.gh.listStars(tracked.issue);
      tracked.count = stars.length;
      return { ...detail, stars: stars.length, starred: stars.some((s) => s.login.toLowerCase() === me) };
    } catch {
      return { ...detail, stars: tracked.count, starred: false };
    }
  }

  /**
   * Stars or unstars a skill as the user. The reaction is made with the user's own token (server:
   * from their session), so GitHub records who starred; the tracking issue is opened by the App.
   */
  private async setStar(user: User, name: string, on: boolean, userGh?: GitHubClient): Promise<StarState> {
    if (!isValidSkillName(name) || !this.latest(name)) throw new ApiError(404, 'Skill not found');
    const me = user.username.toLowerCase();
    if (!this.gh.enabled()) {
      const set = this.localStars.get(name) ?? new Set<string>();
      if (on) set.add(me);
      else set.delete(me);
      this.localStars.set(name, set);
      return { stars: set.size, starred: on };
    }
    const writer = userGh ?? this.gh;
    try {
      await this.syncStars(true);
      const tracked = this.starIssues.get(name);
      let issue = tracked?.issue;
      if (!issue) {
        if (!on) return { stars: 0, starred: false };
        issue = await this.appGh.createStarIssue(name);
      } else if (tracked?.locked) {
        await this.appGh.unlockIssue(issue);
        tracked.locked = false;
      }
      if (on) await writer.addStar(issue);
      else await writer.removeStar(issue, user.username);
      // GitHub's list may lag a moment behind the change just made: trust the change for this user.
      const others = (await this.gh.listStars(issue)).filter((s) => s.login.toLowerCase() !== me).length;
      const stars = others + (on ? 1 : 0);
      this.starIssues.set(name, { name, issue, count: stars, locked: false });
      return { stars, starred: on };
    } catch (e) {
      if (e instanceof ApiError) throw e;
      throw new ApiError(502, `Could not ${on ? 'star' : 'unstar'} ${name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private publishedSummaries(): SkillSummary[] {
    return Object.keys(this.s.skills)
      .sort()
      .map((n) => this.summary(this.latest(n)!));
  }

  private searchSkills(q: URLSearchParams): SkillSummary[] {
    const eq = (['project', 'category', 'framework', 'technology', 'use_case'] as const).map((k) => [k, q.get(k)] as const);
    const client = q.get('client');
    const scope = q.get('scope');
    const terms = (q.get('q') ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    const found = this.publishedSummaries().filter((i) => {
      if (scope && i.scope !== scope) return false;
      for (const [k, v] of eq) if (v && (i[k] ?? '').toLowerCase() !== v.toLowerCase()) return false;
      if (client) {
        const wanted = client === 'both' ? ['claude', 'codex'] : [client];
        if (!wanted.every((c) => i.clients.includes(c as Client))) return false;
      }
      const hay = [i.name, i.description, i.scope === 'global' ? 'global' : (i.project ?? ''), i.category, i.framework, i.technology, i.use_case, ...i.tags].join(' ').toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
    // Default: by name. `stars`: most starred first. `recent`: newest publication first.
    const sort = q.get('sort');
    if (sort === 'stars') found.sort((a, b) => b.stars - a.stars || a.name.localeCompare(b.name));
    if (sort === 'recent') found.sort((a, b) => b.published_at.localeCompare(a.published_at) || a.name.localeCompare(b.name));
    return found;
  }

  private projects(): Project[] {
    const published = this.publishedSummaries();
    // Projects named by published skills or submissions but missing from team.json still show.
    const listed = new Set(this.s.projects.map((p) => p.name));
    const extra = [...new Set([...published.map((s) => s.project), ...this.s.submissions.map((x) => x.metadata.project)])]
      .filter((n): n is string => !!n && !listed.has(n))
      .sort()
      .map((name) => ({ name, description: null }));
    return [...this.s.projects, ...extra].map((p) => ({
      name: p.name,
      description: p.description,
      skills: published.filter((s) => s.project === p.name).length,
      pending: this.s.submissions.filter((x) => x.metadata.project === p.name && x.status === 'pending').length,
    }));
  }

  private facets(): Facets {
    const items = this.publishedSummaries();
    const count = (values: string[]) => {
      const m = new Map<string, number>();
      for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
      return m;
    };
    const sorted = (values: string[]) =>
      [...count(values)].sort(([a], [b]) => (a < b ? -1 : 1)).map(([value, c]) => ({ value, count: c }));
    return {
      project: sorted(items.flatMap((i) => (i.project ? [i.project] : []))),
      category: sorted(items.map((i) => i.category)),
      framework: sorted(items.map((i) => i.framework)),
      technology: sorted(items.map((i) => i.technology)),
      use_case: sorted(items.map((i) => i.use_case)),
      client: (['claude', 'codex'] as const).map((c) => ({ value: c, count: items.filter((i) => i.clients.includes(c)).length })),
      tags: [...count(items.flatMap((i) => i.tags))].sort((a, b) => b[1] - a[1]).map(([value, c]) => ({ value, count: c })),
    };
  }

  private skillDetail(name: string, version: string | null): SkillDetail {
    const latest = isValidSkillName(name) ? this.latest(name) : undefined;
    if (!latest) throw new ApiError(404, 'Skill not found');
    const v = version ? this.s.skills[name].find((x) => x.version === version) : latest;
    if (!v) throw new ApiError(404, `Version ${version} not found`);
    const versions = [...this.s.skills[name]]
      .sort((a, b) => cmpSemver(b.version, a.version))
      .map((x) => ({
        version: x.version,
        content_hash: x.content_hash,
        commit_sha: x.commit_sha,
        published_at: x.published_at,
        file_count: x.files.length,
        size_bytes: x.files.reduce((n, f) => n + f.size, 0),
        changelog: x.versions.find((y) => y.version === x.version)?.changelog ?? null,
      }));
    const history = this.s.submissions
      .filter((x) => x.skill_name === name)
      .flatMap((x) =>
        x.approvals.map((a) => ({
          submission_id: x.id,
          version: x.version,
          decision: a.decision,
          reviewer: a.reviewer.display_name,
          submitted_by: x.submitter.display_name,
          comment: a.comment,
          content_hash: a.content_hash,
          commit_sha: a.commit_sha,
          created_at: a.created_at,
        })),
      )
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    return clone({
      ...v,
      ...this.summary(latest),
      starred: false, // set per user by withStars
      selected_version: v.version,
      skill_md: v.skill_md,
      body: v.body,
      files: v.files,
      compatibility: v.compatibility,
      versions,
      approval_history: history,
    });
  }

  /** The skill folder as <name>/... in a ZIP, the same layout Submit accepts. */
  private download(name: string, version: string | null): BinaryBody {
    const d = this.skillDetail(name, version);
    const files = this.s.skillFiles[`${name}@${d.selected_version}`] ?? {};
    const zip = createZip(Object.entries(files).map(([path, data]) => ({ path: `${name}/${path}`, data })));
    return new BinaryBody(zip, `${name}-${d.selected_version}.zip`);
  }

  private skillFile(name: string, path: string, version: string | null): TextBody {
    const d = this.skillDetail(name, version);
    const text = this.s.skillFiles[`${name}@${d.selected_version}`]?.[path];
    if (text === undefined) throw new ApiError(404, 'File not found');
    return new TextBody(text);
  }

  // ------------------------------------------------------------------ submissions
  private subOut(x: SubmissionDetail): SubmissionDetail {
    const { skill_md: _omit, ...rest } = clone(x);
    return rest as SubmissionDetail;
  }

  private findSub(id: number): SubmissionDetail {
    const sub = this.s.submissions.find((x) => x.id === id);
    if (!sub) throw new ApiError(404, 'Submission not found');
    return sub;
  }

  private canView(sub: SubmissionDetail, user: User): boolean {
    return user.role === 'team_lead' || same(sub.submitter, user);
  }

  private listSubmissions(user: User, q: URLSearchParams): SubmissionDetail[] {
    const scope = q.get('scope') ?? 'mine';
    let list = [...this.s.submissions].sort((a, b) => b.id - a.id);
    if (scope === 'mine') list = list.filter((x) => same(x.submitter, user));
    else this.requireLead(user, 'Team Lead role required to list all submissions');
    const status = q.get('status');
    if (status) list = list.filter((x) => x.status === status);
    return list.map((x) => this.subOut(x));
  }

  private submissionDetail(user: User, id: number): SubmissionDetail {
    const sub = this.findSub(id);
    if (!this.canView(sub, user)) throw new ApiError(403, 'Not allowed to view this submission');
    return clone(sub);
  }

  private submissionFile(user: User, id: number, path: string): TextBody {
    this.submissionDetail(user, id);
    const text = this.s.submissionFiles[String(id)]?.[path];
    if (text === undefined) throw new ApiError(404, 'File not found');
    return new TextBody(text);
  }

  /** Submitted files vs. the latest published version older than the submission. */
  private compare(user: User, id: number): SubmissionCompare {
    const sub = this.submissionDetail(user, id);
    const older = (this.s.skills[sub.skill_name] ?? []).filter((v) => cmpSemver(v.version, sub.version) < 0);
    const base = older.length ? older.reduce((a, b) => (cmpSemver(a.version, b.version) >= 0 ? a : b)) : null;
    const oldFiles = base ? (this.s.skillFiles[`${sub.skill_name}@${base.version}`] ?? {}) : {};
    const newFiles = this.s.submissionFiles[String(id)] ?? {};
    const paths = [...new Set([...Object.keys(oldFiles), ...Object.keys(newFiles)])].sort((a, b) =>
      a === 'SKILL.md' ? -1 : b === 'SKILL.md' ? 1 : a < b ? -1 : 1,
    );
    const files = paths.map((path) => {
      const o = oldFiles[path] ?? null;
      const n = newFiles[path] ?? null;
      const status = o === null ? 'added' : n === null ? 'removed' : o === n ? 'unchanged' : 'modified';
      return { path, status, old_text: o, new_text: n } as const;
    });
    const m = sub.metadata;
    const pairs: [string, string | null, string][] = [
      ['description', base?.description ?? null, sub.description],
      ['scope', base ? scopeLabel(base.scope) : null, scopeLabel(m.scope)],
      ['project', base ? (base.project ?? '—') : null, m.project ?? '—'],
      ['category', base?.category ?? null, m.category],
      ['framework', base?.framework ?? null, m.framework],
      ['technology', base?.technology ?? null, m.technology],
      ['use_case', base?.use_case ?? null, m.use_case],
      ['tags', base ? [...base.tags].sort().join(', ') : null, [...m.tags].sort().join(', ')],
      ['clients', base ? [...base.clients].sort().join(', ') : null, [...m.clients].sort().join(', ')],
    ];
    return {
      base_version: base?.version ?? null,
      head_version: sub.version,
      files: clone(files),
      metadata: base ? pairs.filter(([, o, n]) => o !== n).map(([field, o, n]) => ({ field, old: o, new: n })) : [],
    };
  }

  private audit(actor: User | null, action: string, entityType: string, entityId: string, details: Record<string, unknown>): void {
    const id = Math.max(0, ...this.s.audit.map((a) => a.id)) + 1;
    this.s.audit.push({ id, action, entity_type: entityType, entity_id: entityId, details, created_at: now(), actor: actor ? clone(actor) : null });
  }

  private async createSubmission(user: User, body: unknown, req_gh?: GitHubClient): Promise<SubmissionDetail> {
    if (!(body instanceof FormData)) throw new ApiError(422, 'Expected multipart form data');
    const file = body.get('file');
    if (!(file instanceof Blob)) {
      throw new ApiError(422, 'Invalid marketplace metadata', [{ field: 'file', message: 'Field required' }]);
    }
    const filename = file instanceof File ? file.name : 'upload.zip';
    const field = (k: string) => String(body.get(k) ?? '').trim();
    const list = (k: string) => field(k).split(',').map((s) => s.trim()).filter(Boolean);
    const refuse = (status: number, detail: string, errors: unknown[] | null = null): never => {
      this.audit(user, 'submission.rejected_upload', 'upload', filename, { reason: detail });
      throw new ApiError(status, detail, errors);
    };

    if (file.size > MAX_UPLOAD_BYTES) refuse(400, `Upload is larger than ${MAX_UPLOAD_BYTES} bytes`);
    const lower = filename.toLowerCase();
    const isMarkdown = lower.endsWith('.md') || lower.endsWith('.markdown');
    if (!isMarkdown && !lower.endsWith('.zip')) refuse(400, 'Upload a .zip archive or a single .md file');

    const files: Record<string, string> = {};
    const entryFiles: FileEntry[] = [];
    let dir: string | null = null;
    let safetyCheck = { id: 'archive.safety', level: 'pass' as const, message: 'Archive passed path, symlink, size and type checks' };

    if (isMarkdown) {
      // ---- single Markdown file: it is the skill's SKILL.md (instruction-only skill)
      const bytes = new Uint8Array(await file.arrayBuffer());
      try {
        files['SKILL.md'] = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        refuse(400, 'The Markdown file must be UTF-8 encoded');
      }
      entryFiles.push({ path: 'SKILL.md', size: bytes.length, sha256: await sha256Hex(bytes) });
      safetyCheck = { id: 'upload.markdown', level: 'pass', message: 'Single Markdown file uploaded as SKILL.md (instruction-only skill)' };
    } else {
    // ---- archive safety
    let entries;
    try {
      entries = await readZip(file, ZIP_LIMITS);
    } catch (e) {
      if (!(e instanceof ZipError)) console.error('[mock-api] could not read ZIP', e);
      return refuse(400, e instanceof ZipError ? e.message : `Not a valid ZIP archive (${(e as Error)?.message ?? e})`);
    }
    for (const e of entries) {
      if (e.path.startsWith('/') || /^[A-Za-z]:/.test(e.path) || e.path.split('/').includes('..')) refuse(400, `Path traversal in archive: ${e.path}`);
      if (e.isSymlink) refuse(400, `Symlinks are not allowed: ${e.path}`);
    }
    // Files the OS adds when zipping (macOS Finder: __MACOSX/, .DS_Store, ._*; Windows: Thumbs.db).
    const kept = entries.filter((e) => !isOsJunk(e.path));
    for (const e of kept) {
      if (!allowedFile(e.path)) refuse(400, `File type not allowed in a skill: ${e.path}`);
    }
    const tops = new Set(kept.map((e) => (e.path.includes('/') ? e.path.split('/')[0] : '')));
    // Either one skill folder, or the skill's files zipped directly (SKILL.md at the top).
    const atRoot = kept.some((e) => e.path === 'SKILL.md');
    if (!kept.length) refuse(400, 'The archive is empty');
    if (!atRoot && (tops.size !== 1 || tops.has(''))) {
      const names = [...tops].map((t) => (t === '' ? '(files at the top level)' : `${t}/`)).join(', ');
      refuse(400, `Archive must contain exactly one skill folder (found: ${names}). Zip the skill folder itself, with SKILL.md inside it.`);
    }
    const top = atRoot ? '' : [...tops][0];
    dir = atRoot ? null : top;
    const dec = new TextDecoder('utf-8', { fatal: true });
    for (const e of kept) {
      const rel = atRoot ? e.path : e.path.slice(top.length + 1);
      try {
        files[rel] = dec.decode(e.bytes);
      } catch {
        refuse(400, `Only text files are allowed in the mock API: ${e.path}`);
      }
      entryFiles.push({ path: rel, size: e.bytes.length, sha256: await sha256Hex(e.bytes) });
    }
    entryFiles.sort((a, b) => (a.path < b.path ? -1 : 1));
    }

    // ---- spec validation (a single .md has no folder, so its name is not matched to one)
    const v = validateSkillFiles(files, dir);
    v.checks.push(safetyCheck);
    if (!v.ok || !v.name) refuse(422, 'Skill does not conform to the Agent Skills specification', v.checks);
    const name = v.name!;

    // ---- marketplace metadata
    const version = field('version');
    const fieldErrors: { field: string; message: string }[] = ['version', 'category', 'framework', 'technology', 'use_case']
      .filter((k) => !field(k))
      .map((k) => ({ field: k, message: 'Field required' }));
    const scope = (field('scope') || 'project') as SkillScope;
    if (scope !== 'global' && scope !== 'project') fieldErrors.push({ field: 'scope', message: "Scope must be 'global' or 'project'" });
    if (scope === 'project') {
      if (!field('project')) fieldErrors.push({ field: 'project', message: 'Choose a project for a project-specific skill' });
      else if (!this.projects().some((p) => p.name === field('project'))) fieldErrors.push({ field: 'project', message: 'Choose one of the listed projects' });
    }
    if (version && !/^\d+\.\d+\.\d+$/.test(version)) fieldErrors.push({ field: 'version', message: 'Version must be MAJOR.MINOR.PATCH, e.g. 1.0.0' });
    const clients = list('clients') as Client[];
    if (!clients.length || clients.some((c) => c !== 'claude' && c !== 'codex')) {
      fieldErrors.push({ field: 'clients', message: "Clients must be 'claude' and/or 'codex'" });
    }
    // One-line fields cannot carry line breaks or control characters (they would add keys to metadata/<name>.yaml).
    for (const k of ['category', 'framework', 'technology', 'use_case', 'project'])
      if (/[\u0000-\u001f\u007f]/.test(field(k)) || field(k).length > 100) fieldErrors.push({ field: k, message: 'Use one line of plain text (up to 100 characters)' });
    if (list('tags').some((t) => /[\u0000-\u001f\u007f[\]]/.test(t) || t.length > 40)) fieldErrors.push({ field: 'tags', message: 'Tags are short words separated by commas' });
    if (/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f]/.test(field('changelog')) || field('changelog').length > 2000) fieldErrors.push({ field: 'changelog', message: 'Changelog must be plain text (up to 2000 characters)' });
    if (fieldErrors.length) throw new ApiError(422, 'Invalid marketplace metadata', fieldErrors);

    // ---- workflow rules
    const open = this.s.submissions.find((x) => x.skill_name === name && OPEN_STATUSES.includes(x.status));
    if (open) {
      throw new ApiError(409, `'${name}' already has an open submission (#${open.id}, ${open.status}). Wait for it to be reviewed before submitting another version.`);
    }
    const hashInput = entryFiles.map((f) => `${f.path}\0${f.sha256}\n`).join('');
    const contentHash = `sha256:${await sha256Hex(hashInput)}`;
    const latest = this.latest(name);
    if (latest) {
      if (latest.content_hash === contentHash) throw new ApiError(409, `This exact content is already published as ${name} v${latest.version}`);
      if (cmpSemver(version, latest.version) <= 0) {
        throw new ApiError(409, `Version ${version} must be greater than the published version ${latest.version}`);
      }
    }

    const id = Math.max(0, ...this.s.submissions.map((x) => x.id)) + 1;
    const ts = now();
    const sub: SubmissionDetail = {
      id,
      skill_name: name,
      version,
      description: v.description ?? '',
      status: 'pending',
      content_hash: contentHash,
      original_filename: filename,
      is_update: !!latest,
      metadata: {
        version,
        scope,
        project: scope === 'global' ? null : field('project'),
        category: field('category'),
        framework: field('framework'),
        technology: field('technology'),
        use_case: field('use_case'),
        tags: list('tags'),
        clients,
        changelog: field('changelog') || null,
      },
      validation: v.checks,
      compatibility: analyzeCompatibility(Object.keys(files), v.fm, v.body, clients),
      files: entryFiles,
      publish_error: null,
      github: null,
      created_at: ts,
      updated_at: ts,
      submitter: clone(user),
      approvals: [],
      skill_md: files['SKILL.md'],
    };
    const author = req_gh ?? this.gh;
    if (author.enabled()) {
      // The pull request is the submission in the skills repository; nothing is stored if it fails.
      try {
        sub.github = await author.openSubmission(sub, files);
        sub.id = this.idFor(sub.github.number);
      } catch (e) {
        throw new ApiError(502, e instanceof Error ? e.message : String(e));
      }
    }
    this.s.submissions.push(sub);
    this.s.submissionFiles[String(sub.id)] = files;
    this.audit(user, 'submission.created', 'submission', String(sub.id), { skill: name, version, content_hash: contentHash, is_update: sub.is_update, pull_request: sub.github?.number ?? null });
    return this.subOut(sub);
  }

  // ------------------------------------------------------------------ comments
  private commentOut(c: PullRequestComment): SubmissionComment {
    return { id: c.id, author: clone(this.teamUser(c.login)), body: c.body, created_at: c.createdAt, url: c.url, reply_to: c.replyTo, resolved: c.resolved, bot: c.bot };
  }

  /** The PR's comments, read from GitHub each time, without the app's own rejection comment (shown as the decision). */
  private async readComments(sub: SubmissionDetail): Promise<PullRequestComment[]> {
    try {
      return (await this.gh.listComments(sub.github!.number)).filter((c) => !REJECTION_COMMENT.test(c.body));
    } catch (e) {
      throw new ApiError(502, `Could not read the comments: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private async commentsOf(sub: SubmissionDetail): Promise<SubmissionComment[]> {
    if (!sub.github) return clone(this.localComments.get(sub.id) ?? []);
    return (await this.readComments(sub)).map((c) => this.commentOut(c));
  }

  /** The discussion on a submission. The submitter and Team Leads see it. */
  private async listComments(user: User, id: number): Promise<SubmissionComment[]> {
    return this.commentsOf(this.submissionDetail(user, id));
  }

  /** Comments as the user, with their own token (server: from their session), so GitHub records the author. */
  private async addComment(user: User, id: number, req: { body?: unknown; reply_to?: unknown } | null, userGh?: GitHubClient): Promise<SubmissionComment> {
    const sub = this.submissionDetail(user, id);
    const body = typeof req?.body === 'string' ? req.body.trim() : '';
    if (!body) throw new ApiError(422, 'Write a comment first');
    if (body.length > MAX_COMMENT_CHARS) throw new ApiError(422, `A comment can be up to ${MAX_COMMENT_CHARS} characters`);
    // Otherwise a submitter's comment could be read back as a Team Lead's rejection.
    if (REJECTION_COMMENT.test(body)) throw new ApiError(422, "A comment cannot start with the app's rejection text");
    // Nor may the text carry the app's own hidden markers (which thread a reply belongs to).
    if (body.includes('<!-- team-skills-hub:')) throw new ApiError(422, "A comment cannot contain the app's hidden markers");
    let replyTo: number | null = null;
    if (req?.reply_to !== undefined && req.reply_to !== null) {
      const thread = toThreads(await this.commentsOf(sub)).find((t) => t.root.id === req.reply_to);
      if (!thread) throw new ApiError(404, 'The comment you are replying to no longer exists');
      replyTo = thread.root.id;
    }
    if (!sub.github) {
      const list = this.localComments.get(id) ?? [];
      const comment: SubmissionComment = { id: list.length + 1, author: clone(user), body, created_at: now(), url: null, reply_to: replyTo, resolved: false, bot: false };
      this.localComments.set(id, [...list, comment]);
      return clone(comment);
    }
    try {
      return this.commentOut(await (userGh ?? this.gh).addComment(sub.github.number, body, replyTo));
    } catch (e) {
      throw new ApiError(502, e instanceof Error ? e.message : String(e));
    }
  }

  /** Resolves or reopens a thread: whoever started it, or a Team Lead (so a submitter cannot dismiss a reviewer's comment). */
  private async setResolved(user: User, id: number, commentId: number, resolved: boolean, userGh?: GitHubClient): Promise<SubmissionComment> {
    const sub = this.submissionDetail(user, id);
    const raw = sub.github ? await this.readComments(sub) : [];
    const comments = sub.github ? raw.map((c) => this.commentOut(c)) : (this.localComments.get(id) ?? []);
    const root = toThreads(comments).find((t) => t.root.id === commentId)?.root;
    if (!root) throw new ApiError(404, 'Comment not found');
    if (user.role !== 'team_lead' && !same(root.author, user)) throw new ApiError(403, 'Only the person who started this thread or a Team Lead can do this');
    if (root.resolved !== resolved && sub.github) {
      try {
        await (userGh ?? this.gh).setCommentResolved(raw.find((c) => c.id === commentId)!.nodeId, resolved);
      } catch (e) {
        throw new ApiError(502, e instanceof Error ? e.message : String(e));
      }
    }
    root.resolved = resolved;
    return clone(root);
  }

  // ------------------------------------------------------------------ review
  private reviewable(user: User, id: number, verb: 'approved' | 'rejected'): SubmissionDetail {
    this.requireLead(user, 'Only a Team Lead can review submissions');
    const sub = this.findSub(id);
    if (sub.status !== 'pending') {
      throw new ApiError(409, `Submission is ${sub.status}; only pending submissions can be ${verb}`);
    }
    return sub;
  }

  private addApproval(sub: SubmissionDetail, user: User, decision: Approval['decision'], comment: string): Approval {
    const id = Math.max(0, ...this.s.submissions.flatMap((x) => x.approvals.map((a) => a.id))) + 1;
    const a: Approval = { id, decision, comment, content_hash: sub.content_hash, commit_sha: null, created_at: now(), reviewer: clone(user) };
    sub.approvals.push(a);
    sub.updated_at = a.created_at;
    return a;
  }

  private async approve(user: User, id: number, comment: string): Promise<SubmissionDetail> {
    const open = openThreadCount(await this.commentsOf(this.reviewable(user, id, 'approved')));
    if (open) throw new ApiError(409, `Resolve all comments before approving (${open} still open)`);
    // Checked again: someone else may have decided while the comments were being read.
    const sub = this.reviewable(user, id, 'approved');
    const latest = this.latest(sub.skill_name);
    if (latest && cmpSemver(sub.version, latest.version) <= 0) {
      throw new ApiError(409, `Version ${sub.version} is not newer than published ${latest.version}`);
    }
    const approval = this.addApproval(sub, user, 'approved', comment);
    sub.status = 'approved';
    this.audit(user, 'submission.approved', 'submission', String(id), { skill: sub.skill_name, version: sub.version, content_hash: sub.content_hash });
    await this.publish(sub, approval, user);
    return this.subOut(sub);
  }

  private async reject(user: User, id: number, comment: string): Promise<SubmissionDetail> {
    const sub = this.reviewable(user, id, 'rejected');
    if (!comment.trim()) throw new ApiError(422, 'A rejection comment is required');
    if (sub.github) {
      try {
        await this.appGh.reject(sub.github, user.username, comment.trim());
      } catch (e) {
        throw new ApiError(502, e instanceof Error ? e.message : String(e));
      }
    }
    this.addApproval(sub, user, 'rejected', comment.trim());
    sub.status = 'rejected';
    this.audit(user, 'submission.rejected', 'submission', String(id), { skill: sub.skill_name, version: sub.version, comment: comment.trim() });
    return this.subOut(sub);
  }

  private async retryPublish(user: User, id: number): Promise<SubmissionDetail> {
    this.requireLead(user, 'Only a Team Lead can retry publication');
    const sub = this.findSub(id);
    if (sub.status !== 'publish_failed') throw new ApiError(409, 'Only submissions whose publication failed can be retried');
    const approval = sub.approvals.find((a) => a.decision === 'approved');
    if (!approval) throw new ApiError(409, 'Submission has no approval record');
    await this.publish(sub, approval, user);
    return this.subOut(sub);
  }

  /**
   * Commits the version and adds it to the catalog. With GitHub sync the PR is merged and
   * its merge commit is the version's commit; otherwise the commit is simulated.
   */
  private async publish(sub: SubmissionDetail, approval: Approval, actor: User): Promise<void> {
    let sha = randomHex(40);
    if (sub.github) {
      const record = {
        skill: sub.skill_name,
        version: sub.version,
        content_hash: sub.content_hash,
        submission_id: sub.id,
        submitted_by: sub.submitter.username,
        approved_by: approval.reviewer.username,
        approved_at: approval.created_at,
        comment: approval.comment,
      };
      try {
        sha = await this.appGh.publish(sub, sub.github, record, approval.reviewer.username);
      } catch (e) {
        const error = e instanceof Error ? e.message : String(e);
        sub.status = 'publish_failed';
        sub.publish_error = error;
        sub.updated_at = now();
        this.audit(actor, 'skill.publish_failed', 'skill', sub.skill_name, { version: sub.version, submission_id: sub.id, error });
        return;
      }
    }
    const ts = now();
    const { body } = splitFrontmatter(sub.skill_md);
    const prev = this.latest(sub.skill_name);
    const owner = prev?.owner ?? sub.submitter.display_name;
    const m = sub.metadata;
    const detail: StoredSkill = {
      name: sub.skill_name,
      description: sub.description,
      scope: m.scope,
      project: m.project,
      category: m.category,
      framework: m.framework,
      technology: m.technology,
      use_case: m.use_case,
      tags: [...m.tags],
      clients: [...m.clients],
      version: sub.version,
      status: 'approved',
      content_hash: sub.content_hash,
      commit_sha: sha,
      published_at: ts,
      portable: sub.compatibility.portable,
      client_status: Object.fromEntries(Object.entries(sub.compatibility.clients).map(([k, c]) => [k, c.status])),
      selected_version: sub.version,
      skill_md: sub.skill_md,
      body,
      files: clone(sub.files),
      compatibility: clone(sub.compatibility),
      owner,
      // Only this version's changelog is read back from here (see skillDetail).
      versions: [{ version: sub.version, content_hash: sub.content_hash, commit_sha: sha, published_at: ts, file_count: sub.files.length, size_bytes: sub.files.reduce((n, f) => n + f.size, 0), changelog: m.changelog ?? null }],
      approval_history: [],
    };
    (this.s.skills[sub.skill_name] ??= []).push(detail);
    this.s.skillFiles[`${sub.skill_name}@${sub.version}`] = clone(this.s.submissionFiles[String(sub.id)] ?? {});
    approval.commit_sha = sha;
    sub.status = 'published';
    sub.publish_error = null;
    sub.updated_at = ts;
    this.s.headCommit = sha;
    this.audit(actor, 'skill.published', 'skill', sub.skill_name, { version: sub.version, commit_sha: sha, content_hash: sub.content_hash, submission_id: sub.id });
  }

  // ------------------------------------------------------------------ stats
  private stats(user: User): Stats {
    const subs = this.s.submissions;
    return {
      published_skills: Object.keys(this.s.skills).length,
      pending_submissions: subs.filter((x) => x.status === 'pending').length,
      my_open_submissions: subs.filter((x) => same(x.submitter, user) && OPEN_STATUSES.includes(x.status)).length,
      categories: new Set(Object.keys(this.s.skills).map((n) => this.latest(n)!.category)).size,
      head_commit: this.s.headCommit,
      recent_activity: clone([...this.s.audit].sort((a, b) => b.id - a.id).slice(0, 8)),
    };
  }
}

export const mockDb = new MockDb();
