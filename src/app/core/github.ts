import { GITHUB_CLIENT_ID, GITHUB_REPO } from './config';
import { deviceFlow } from './github-auth';
import { GitHubPullRequest, Submission } from './models';

/**
 * GitHub sync for the approved skills repository: a submission is a pull request,
 * approval merges it, rejection closes it. Shared by the browser (the signed-in user's token,
 * kept in localStorage) and the server (a user's token from the session cookie, or the GitHub
 * App's installation token). No Angular imports: the server bundles this file too.
 */
export interface GitHubSettings {
  /** `owner/repo` of the approved skills repository (GITHUB_REPO). */
  repo: string;
  /** User token from "Sign in with GitHub"; empty when signed out. */
  token: string;
  /** Set for "Sign in with GitHub" tokens that expire (8 hours); used to renew them. */
  refreshToken?: string;
  /** Epoch ms when `token` expires. */
  expiresAt?: number;
}

const STORAGE_KEY = 'team-skills-hub.github';
const API = 'https://api.github.com';
const BASE_BRANCH = 'main';

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}

/** `team.json` at the root of the skills repository: who is on the team and who reviews. */
export interface TeamConfig {
  /** GitHub usernames of Team Leads (reviewers). */
  leads: string[];
  /** GitHub usernames of the other team members. */
  members: string[];
  /** Customer projects a skill can belong to (optional). */
  projects?: { name: string; description: string | null }[];
}

/** A value read as `settings()` and changed with `settings.set(v)` (the old signal API). */
type Store<T> = (() => T) & { set(v: T): void };
function store<T>(initial: T): Store<T> {
  let value = initial;
  const get = (() => value) as Store<T>;
  get.set = (v: T) => (value = v);
  return get;
}

export interface GitHubClientOptions {
  /** `owner/repo`; default GITHUB_REPO. */
  repo?: string;
  /** A fixed token (server: the session user's token). */
  token?: string;
  /** Called before every request for a token (server: the GitHub App's installation token). */
  tokenProvider?: () => Promise<string>;
  /** REST API base; default https://api.github.com. */
  apiBase?: string;
}

function load(): GitHubSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<GitHubSettings>;
    return {
      repo: GITHUB_REPO,
      token: raw.token ?? '',
      refreshToken: raw.refreshToken,
      expiresAt: raw.expiresAt,
    };
  } catch {
    return { repo: GITHUB_REPO, token: '' };
  }
}

/** Marketplace metadata YAML, in the format of `metadata/<name>.yaml` (docs/metadata-format.md). */
export function metadataYaml(sub: Submission): string {
  const m = sub.metadata;
  const q = (v: string) =>
    /[:#[\]{},&*!|>'"%@`\u0000-\u001f\u007f]/.test(v) || v !== v.trim() || v === ''
      ? JSON.stringify(v)
      : v;
  const lines = [`name: ${sub.skill_name}`, `version: ${sub.version}`, `scope: ${m.scope}`];
  if (m.scope === 'project' && m.project) lines.push(`project: ${q(m.project)}`);
  lines.push(
    `category: ${q(m.category)}`,
    `framework: ${q(m.framework)}`,
    `technology: ${q(m.technology)}`,
    `use_case: ${q(m.use_case)}`,
    `tags: [${[...m.tags].sort().map(q).join(', ')}]`,
    `clients: [${m.clients.map(q).join(', ')}]`,
    `owner: ${q(sub.submitter.username)}`,
  );
  if (m.changelog) lines.push(`changelog: ${q(m.changelog)}`);
  return lines.join('\n') + '\n';
}

/** Reads `metadata/<name>.yaml` as written by metadataYaml (flat keys, [a, b] lists, JSON-quoted strings). */
export function parseMetadataYaml(text: string): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  const scalar = (v: string) => (v.startsWith('"') ? (JSON.parse(v) as string) : v);
  for (const line of text.split(/\r?\n/)) {
    const m = /^([a-z_]+):\s*(.*)$/.exec(line);
    if (!m) continue;
    const v = m[2].trim();
    out[m[1]] = v.startsWith('[')
      ? v
          .slice(1, -1)
          .split(',')
          .map((x) => scalar(x.trim()))
          .filter(Boolean)
      : scalar(v);
  }
  return out;
}

/**
 * Stars: each published skill has one tracking issue in the skills repository, labelled
 * STAR_LABEL and marked with starMarker(name) in its body. A star is the user's 👍 reaction on it,
 * so GitHub keeps exactly one per person and records who gave it. No commits are involved.
 */
export const STAR_LABEL = 'skill-stars';
export const STAR_REACTION = '+1';
export const starMarker = (name: string) => `<!-- team-skills-hub:stars:${name} -->`;
const STAR_MARKER_RE = /<!-- team-skills-hub:stars:([a-z0-9]+(?:-[a-z0-9]+)*) -->/;

/** A skill's tracking issue and its star count, as listed. */
export interface StarIssue {
  name: string;
  issue: number;
  count: number;
  /** GitHub refuses reactions made through an app on a locked issue; such issues are unlocked first. */
  locked?: boolean;
}

/** One person's star: the reaction id is needed to remove it. */
export interface Star {
  login: string;
  reactionId: number;
}

/**
 * The comment `reject` posts, read back to show who rejected a submission and why. People's own
 * comments must never match it (see MockDb.addComment), or they could pass for a rejection.
 */
export const REJECTION_COMMENT = /^Rejected by (\S+) in Team Skills Hub:\s*([\s\S]*)$/;

/** Ends a reply's text on GitHub (invisible there): which comment's thread it belongs to. */
const REPLY_MARKER = /\s*<!-- team-skills-hub:reply-to:(\d+) -->\s*$/;

/** A comment on a submission's pull request. */
export interface PullRequestComment {
  id: number;
  /** GitHub's global id, for the GraphQL API. */
  nodeId: string;
  login: string;
  bot: boolean;
  /** Without the reply marker. */
  body: string;
  replyTo: number | null;
  /** Hidden on GitHub ("marked as resolved"). */
  resolved: boolean;
  createdAt: string;
  url: string;
}

/** Splits a comment's text on GitHub into what the person wrote and the thread it replies in. */
function splitReply(raw: string): { body: string; replyTo: number | null } {
  const m = REPLY_MARKER.exec(raw);
  return m ? { body: raw.slice(0, m.index), replyTo: Number(m[1]) } : { body: raw, replyTo: null };
}

const COMMENTS_QUERY = `query($owner: String!, $name: String!, $number: Int!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      comments(first: 100, after: $after) {
        nodes { id fullDatabaseId body createdAt url isMinimized author { login __typename } }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
}`;

interface CommentsPage {
  repository: {
    pullRequest: {
      comments: {
        nodes: {
          id: string;
          fullDatabaseId: string;
          body: string;
          createdAt: string;
          url: string;
          isMinimized: boolean;
          author: { login: string; __typename: string } | null;
        }[];
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
      };
    } | null;
  } | null;
}

/** An open submission pull request, read back from GitHub. */
export interface RemoteSubmission {
  pr: GitHubPullRequest;
  author: string;
  createdAt: string;
  name: string;
  version: string;
  /** Skill files relative to the skill folder. */
  files: Record<string, string>;
  metadata: Record<string, string | string[]>;
  /** approvals/<name>/<version>.json when an approval was recorded on the branch. */
  approval: Record<string, unknown> | null;
  /** open = pending review, merged = published, closed = rejected. */
  state: 'open' | 'merged' | 'closed';
  closedAt: string | null;
  mergeSha: string | null;
  /** The reviewer's comment the app posted when rejecting. */
  rejection: { by: string; comment: string } | null;
  /** True when the caller said it already knows this PR in this state: files etc. not read. */
  light?: boolean;
}

/** A skill as published on main: its files, metadata and approval records. */
export interface PublishedSkill {
  name: string;
  files: Record<string, string>;
  metadata: Record<string, string | string[]>;
  /** approvals/<name>/<version>.json, one per published version. */
  approvals: Record<string, unknown>[];
  /** Last commit on main that changed the skill. */
  commit: { sha: string; date: string } | null;
}

/** Branches the app creates: submit/<name>-v<version>-<random>. */
const SUBMIT_BRANCH = /^submit\/(.+)-v(\d+\.\d+\.\d+)-[0-9a-f]+$/;

function prBody(sub: Submission): string {
  const m = sub.metadata;
  const failed = sub.validation.filter((c) => c.level !== 'pass');
  return [
    `**${sub.skill_name} v${sub.version}** submitted by ${sub.submitter.display_name} via Team Skills Hub.`,
    '',
    `> ${sub.description}`,
    '',
    '| Field | Value |',
    '|---|---|',
    `| Scope | ${m.scope === 'global' ? 'Global' : `Project: ${m.project}`} |`,
    `| Category | ${m.category} |`,
    `| Framework / technology | ${m.framework} / ${m.technology} |`,
    `| Use case | ${m.use_case} |`,
    `| Clients | ${m.clients.join(', ')} |`,
    `| Update | ${sub.is_update ? 'yes' : 'no (new skill)'} |`,
    `| Content hash | \`${sub.content_hash}\` |`,
    '',
    failed.length
      ? `Validation warnings:\n${failed.map((c) => `- ${c.message}`).join('\n')}`
      : 'Validation: all checks passed.',
    '',
    'Review and approve in Team Skills Hub; do not merge this PR by hand.',
  ].join('\n');
}

export class GitHubClient {
  readonly settings: Store<GitHubSettings>;
  /** Browser singleton only: the token is kept in localStorage and renewed with the refresh token. */
  private readonly persist: boolean;
  private readonly tokenProvider?: () => Promise<string>;
  private readonly api: string;

  constructor(options?: GitHubClientOptions) {
    this.persist = !options;
    this.tokenProvider = options?.tokenProvider;
    this.api = options?.apiBase ?? API;
    this.settings = store<GitHubSettings>(
      options ? { repo: options.repo ?? GITHUB_REPO, token: options.token ?? '' } : load(),
    );
  }

  /** True when a token is configured; submissions then go to GitHub. */
  enabled(): boolean {
    return (
      (!!this.settings().token || !!this.tokenProvider) &&
      /^[\w.-]+\/[\w.-]+$/.test(this.settings().repo)
    );
  }

  save(s: GitHubSettings): void {
    const next: GitHubSettings = {
      repo: this.persist ? GITHUB_REPO : this.settings().repo,
      token: s.token.trim(),
    };
    if (next.token && s.refreshToken) next.refreshToken = s.refreshToken;
    if (next.token && s.expiresAt) next.expiresAt = s.expiresAt;
    this.settings.set(next);
    if (!this.persist) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable: keep for this session only */
    }
  }

  repoUrl(): string {
    return `https://github.com/${this.settings().repo}`;
  }

  /**
   * Checks the token can write branches (creates and deletes a throwaway ref) and returns the
   * token's GitHub login. Repository `permissions` describe the user, not a fine-grained token,
   * so only a real write proves Contents: read and write.
   */
  async testConnection(): Promise<string> {
    const me = await this.whoAmI();
    const base = await this.call<{ object: { sha: string } }>(
      'GET',
      `/git/ref/heads/${BASE_BRANCH}`,
    );
    const ref = `token-check-${crypto.randomUUID().slice(0, 8)}`;
    try {
      await this.call('POST', '/git/refs', { ref: `refs/heads/${ref}`, sha: base.object.sha });
    } catch (e) {
      throw new GitHubError(
        `Your GitHub account '${me.login}' can read ${this.settings().repo} but cannot write to it. Ask the repository owner to add you as a collaborator, then accept the invitation (github.com/${this.settings().repo}/invitations) and sign in again. (${(e as Error).message})`,
        403,
      );
    }
    await this.deleteBranch(ref);
    return me.login;
  }

  /** The GitHub account the token belongs to. */
  async whoAmI(): Promise<{ login: string; name: string | null }> {
    return this.request('GET', `${this.api}/user`);
  }

  /** Reads `team.json` from the default branch. */
  async team(): Promise<TeamConfig> {
    let raw: string;
    try {
      raw = await this.call<string>(
        'GET',
        `/contents/team.json?ref=${BASE_BRANCH}`,
        undefined,
        true,
      );
    } catch (e) {
      if (e instanceof GitHubError && e.status === 404) {
        throw new GitHubError(
          `team.json was not found on ${BASE_BRANCH} in ${this.settings().repo}. Add it to define Team Leads and members.`,
          404,
        );
      }
      throw e;
    }
    let t: Partial<TeamConfig>;
    try {
      t = JSON.parse(raw) as Partial<TeamConfig>;
    } catch {
      throw new GitHubError('team.json is not valid JSON');
    }
    const names = (v: unknown) =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()) : [];
    const leads = names(t.leads);
    if (!leads.length)
      throw new GitHubError('team.json must list at least one Team Lead in "leads"');
    const projects = (Array.isArray(t.projects) ? (t.projects as unknown[]) : [])
      .map((p) =>
        typeof p === 'string'
          ? { name: p.trim(), description: null }
          : p && typeof p === 'object' && typeof (p as { name?: unknown }).name === 'string'
            ? {
                name: (p as { name: string }).name.trim(),
                description:
                  typeof (p as { description?: unknown }).description === 'string'
                    ? (p as { description: string }).description
                    : null,
              }
            : null,
      )
      .filter((p): p is { name: string; description: string | null } => !!p && !!p.name);
    return { leads, members: names(t.members), projects };
  }

  /** Commits the submitted skill and its metadata to a new branch and opens a pull request. */
  async openSubmission(sub: Submission, files: Record<string, string>): Promise<GitHubPullRequest> {
    const base = await this.call<{ object: { sha: string } }>(
      'GET',
      `/git/ref/heads/${BASE_BRANCH}`,
    );
    const baseCommit = await this.call<{ tree: { sha: string } }>(
      'GET',
      `/git/commits/${base.object.sha}`,
    );
    const dir = `skills/${sub.skill_name}/`;
    const existing = await this.call<{ tree: { path: string; type: string }[] }>(
      'GET',
      `/git/trees/${base.object.sha}?recursive=1`,
    );
    const removed = existing.tree.filter(
      (t) => t.type === 'blob' && t.path.startsWith(dir) && !(t.path.slice(dir.length) in files),
    );
    const tree = await this.call<{ sha: string }>('POST', '/git/trees', {
      base_tree: baseCommit.tree.sha,
      tree: [
        ...Object.entries(files).map(([p, content]) => ({
          path: dir + p,
          mode: '100644',
          type: 'blob',
          content,
        })),
        ...removed.map((t) => ({ path: t.path, mode: '100644', type: 'blob', sha: null })),
        {
          path: `metadata/${sub.skill_name}.yaml`,
          mode: '100644',
          type: 'blob',
          content: metadataYaml(sub),
        },
      ],
    });
    const commit = await this.call<{ sha: string }>('POST', '/git/commits', {
      message: `Submit ${sub.skill_name} v${sub.version}\n\nContent-Hash: ${sub.content_hash}\nSubmitted-By: ${sub.submitter.username}`,
      tree: tree.sha,
      parents: [base.object.sha],
    });
    // Random suffix: the mock's submission ids restart on reload, branch names must not collide.
    const branch = `submit/${sub.skill_name}-v${sub.version}-${crypto.randomUUID().slice(0, 6)}`;
    await this.call('POST', '/git/refs', { ref: `refs/heads/${branch}`, sha: commit.sha });
    const pr = await this.call<{ number: number; html_url: string }>('POST', '/pulls', {
      title: `Publish ${sub.skill_name} v${sub.version}`,
      head: branch,
      base: BASE_BRANCH,
      body: prBody(sub),
    });
    return { number: pr.number, url: pr.html_url, branch };
  }

  /** Reads a file at a commit (raw text). */
  private readAt(path: string, sha: string): Promise<string> {
    return this.call<string>(
      'GET',
      `/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${sha}`,
      undefined,
      true,
    );
  }

  /** The submission pull requests (newest 50, open and closed) with their files, metadata and outcome. */
  async listSubmissionPullRequests(
    needsDetail: (pr: number, state: RemoteSubmission['state']) => boolean = () => true,
  ): Promise<RemoteSubmission[]> {
    const pulls = await this.call<
      {
        number: number;
        html_url: string;
        state: 'open' | 'closed';
        created_at: string;
        closed_at: string | null;
        merged_at: string | null;
        merge_commit_sha: string | null;
        user: { login: string };
        head: { ref: string; sha: string; repo: { full_name: string } | null };
      }[]
    >('GET', `/pulls?state=all&base=${BASE_BRANCH}&sort=created&direction=desc&per_page=50`);
    const repo = this.settings().repo.toLowerCase();
    const mine = pulls.filter(
      (p) =>
        (p.head.repo?.full_name.toLowerCase() ?? repo) === repo && SUBMIT_BRANCH.test(p.head.ref),
    );
    return Promise.all(
      mine.map(async (p) => {
        const [, name, version] = SUBMIT_BRANCH.exec(p.head.ref)!;
        const state = p.merged_at ? 'merged' : p.state === 'closed' ? 'closed' : 'open';
        const base = {
          pr: { number: p.number, url: p.html_url, branch: p.head.ref },
          author: p.user.login,
          createdAt: p.created_at,
          name,
          version,
          state,
          closedAt: p.merged_at ?? p.closed_at,
          mergeSha: p.merged_at ? p.merge_commit_sha : null,
        } as const;
        // Already known in this state: skip reading its files (saves several calls per PR).
        if (!needsDetail(p.number, state)) {
          return {
            ...base,
            files: {},
            metadata: {},
            approval: null,
            rejection: null,
            light: true,
          } satisfies RemoteSubmission;
        }
        const tree = await this.call<{ tree: { path: string; type: string }[] }>(
          'GET',
          `/git/trees/${p.head.sha}?recursive=1`,
        );
        const paths = tree.tree.filter((t) => t.type === 'blob').map((t) => t.path);
        const dir = `skills/${name}/`;
        const files: Record<string, string> = {};
        for (const path of paths.filter((x) => x.startsWith(dir)))
          files[path.slice(dir.length)] = await this.readAt(path, p.head.sha);
        const metaPath = `metadata/${name}.yaml`;
        const approvalPath = `approvals/${name}/${version}.json`;
        const metadata = paths.includes(metaPath)
          ? parseMetadataYaml(await this.readAt(metaPath, p.head.sha))
          : {};
        const approval = paths.includes(approvalPath)
          ? (JSON.parse(await this.readAt(approvalPath, p.head.sha)) as Record<string, unknown>)
          : null;
        let rejection: RemoteSubmission['rejection'] = null;
        if (state === 'closed') {
          const comments = await this.call<{ body: string; user: { login: string } }[]>(
            'GET',
            `/issues/${p.number}/comments?per_page=100`,
          );
          const c = comments
            .reverse()
            .find((x) => REJECTION_COMMENT.test(x.body));
          if (c) {
            const m = REJECTION_COMMENT.exec(c.body)!;
            rejection = { by: m[1], comment: m[2].trim() };
          }
        }
        return { ...base, files, metadata, approval, rejection } satisfies RemoteSubmission;
      }),
    );
  }

  /** SHA of main's newest commit (one cheap call; used to skip re-reading an unchanged catalog). */
  async mainHead(): Promise<string> {
    const ref = await this.call<{ object: { sha: string } }>(
      'GET',
      `/git/ref/heads/${BASE_BRANCH}`,
    );
    return ref.object.sha;
  }

  /** Every skill published on main, read from metadata/, skills/ and approvals/. Also returns main's head. */
  async listPublishedSkills(): Promise<{ head: string; skills: PublishedSkill[] }> {
    const ref = await this.call<{ object: { sha: string } }>(
      'GET',
      `/git/ref/heads/${BASE_BRANCH}`,
    );
    const head = ref.object.sha;
    const tree = await this.call<{ tree: { path: string; type: string }[] }>(
      'GET',
      `/git/trees/${head}?recursive=1`,
    );
    const paths = tree.tree.filter((t) => t.type === 'blob').map((t) => t.path);
    const names = paths
      .map((p) => /^metadata\/([a-z0-9-]+)\.yaml$/.exec(p)?.[1])
      .filter((n): n is string => !!n);
    const skills = await Promise.all(
      names.map(async (name) => {
        const dir = `skills/${name}/`;
        const files: Record<string, string> = {};
        for (const path of paths.filter((x) => x.startsWith(dir)))
          files[path.slice(dir.length)] = await this.readAt(path, head);
        const metadata = parseMetadataYaml(await this.readAt(`metadata/${name}.yaml`, head));
        const approvals = await Promise.all(
          paths
            .filter((x) => x.startsWith(`approvals/${name}/`) && x.endsWith('.json'))
            .map(async (x) => JSON.parse(await this.readAt(x, head)) as Record<string, unknown>),
        );
        const commits = await this.call<{ sha: string; commit: { committer: { date: string } } }[]>(
          'GET',
          `/commits?sha=${head}&path=${encodeURIComponent(`skills/${name}`)}&per_page=1`,
        );
        const commit = commits.at(0)
          ? { sha: commits.at(0)!.sha, date: commits.at(0)!.commit.committer.date }
          : null;
        return { name, files, metadata, approvals, commit };
      }),
    );
    return { head, skills: skills.filter((x) => 'SKILL.md' in x.files) };
  }

  /** Adds the approval record to the branch and squash-merges the PR. Returns the merge commit SHA. */
  async publish(
    sub: Submission,
    pr: GitHubPullRequest,
    approval: Record<string, unknown>,
    approvedBy: string,
  ): Promise<string> {
    const commit = await this.addApprovalRecord(sub, pr, approval).catch((e: unknown) => {
      // The branch moved under us (e.g. a previous attempt's push): read it again, once.
      if (e instanceof GitHubError && e.status === 422 && /fast forward/i.test(e.message)) {
        return this.addApprovalRecord(sub, pr, approval);
      }
      throw e;
    });
    // A real GitHub approval, after the last push so it is not dismissed as stale. GitHub never
    // lets the PR's author approve, so a lead publishing their own submission skips this and the
    // merge relies on the ruleset's bypass for repository admins (.github/rulesets/protect-main.json).
    const ownPullRequest = sub.submitter.username.toLowerCase() === approvedBy.toLowerCase();
    if (!ownPullRequest) {
      await this.call('POST', `/pulls/${pr.number}/reviews`, {
        commit_id: commit.sha,
        event: 'APPROVE',
        body: `Approved in Team Skills Hub by ${approvedBy}.`,
      });
    }
    const merged = await this.merge(pr, ownPullRequest, {
      merge_method: 'squash',
      sha: commit.sha,
      commit_title: `Publish ${sub.skill_name} v${sub.version}`,
      commit_message: `Content-Hash: ${sub.content_hash}\nSubmission: ${sub.id}\nApproved-By: ${approvedBy}`,
    });
    await this.deleteBranch(pr.branch);
    return merged.sha;
  }

  /** Commits approvals/<name>/<version>.json to the PR branch; returns the branch head after it. */
  private async addApprovalRecord(
    sub: Submission,
    pr: GitHubPullRequest,
    approval: Record<string, unknown>,
  ): Promise<{ sha: string }> {
    const head = await this.call<{ object: { sha: string } }>('GET', `/git/ref/heads/${pr.branch}`);
    const headCommit = await this.call<{ tree: { sha: string } }>(
      'GET',
      `/git/commits/${head.object.sha}`,
    );
    const tree = await this.call<{ sha: string }>('POST', '/git/trees', {
      base_tree: headCommit.tree.sha,
      tree: [
        {
          path: `approvals/${sub.skill_name}/${sub.version}.json`,
          mode: '100644',
          type: 'blob',
          content: JSON.stringify(approval, null, 2) + '\n',
        },
      ],
    });
    // On Retry the branch already holds this record: reuse its head instead of an empty commit.
    const commit =
      tree.sha === headCommit.tree.sha
        ? { sha: head.object.sha }
        : await this.call<{ sha: string }>('POST', '/git/commits', {
            message: `Approve ${sub.skill_name} v${sub.version}`,
            tree: tree.sha,
            parents: [head.object.sha],
          });
    if (commit.sha !== head.object.sha) {
      await this.call('PATCH', `/git/refs/heads/${pr.branch}`, { sha: commit.sha });
    }
    return commit;
  }

  /** Time to wait for GitHub's background mergeability check after a push. */
  static mergeCheckTimeoutMs = 20_000;

  /**
   * GitHub computes whether a PR can merge in the background after every push; merging before
   * that finishes fails with 405 "Pull Request is not mergeable". So wait for the check first.
   */
  /** Polls until GitHub has worked out whether the PR can merge; returns its mergeable_state. */
  private async waitUntilMergeable(pr: GitHubPullRequest): Promise<string> {
    const deadline = Date.now() + GitHubClient.mergeCheckTimeoutMs;
    for (;;) {
      const p = await this.call<{ mergeable: boolean | null; mergeable_state: string }>(
        'GET',
        `/pulls/${pr.number}`,
      );
      if (p.mergeable === false || p.mergeable_state === 'dirty') {
        throw new GitHubError(
          `Pull request #${pr.number} has merge conflicts with main. Resolve them on GitHub, then Retry.`,
          409,
        );
      }
      if ((p.mergeable === true && p.mergeable_state !== 'unknown') || Date.now() > deadline)
        return p.mergeable_state;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  /** Attempts at merging when GitHub answers "not mergeable" while it is still checking. */
  static mergeAttempts = 3;

  private async merge(
    pr: GitHubPullRequest,
    ownPullRequest: boolean,
    body: Record<string, unknown>,
  ): Promise<{ sha: string }> {
    let state: string;
    for (let attempt = 1; ; attempt++) {
      state = await this.waitUntilMergeable(pr);
      try {
        return await this.call<{ sha: string }>('PUT', `/pulls/${pr.number}/merge`, body);
      } catch (e) {
        if (!(e instanceof GitHubError) || e.status !== 405) throw e;
        if (/rule|review|approv/i.test(e.message)) {
          throw new GitHubError(
            ownPullRequest
              ? `GitHub's ruleset on main blocked merging your own submission: set required approvals to 0 and turn off "Require review from Code Owners". (${e.message})`
              : `GitHub's ruleset on main blocked the merge. (${e.message})`,
            405,
          );
        }
        // "Pull Request is not mergeable" right after a push: GitHub is still checking. Try again.
        if (attempt >= GitHubClient.mergeAttempts) {
          throw new GitHubError(
            `${e.message} (GitHub's merge state for #${pr.number}: ${state}). Try Retry in a minute.`,
            405,
          );
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
  }

  // ------------------------------------------------------------------ stars

  /**
   * Every skill's tracking issue with its star count (from the issue's reaction summary).
   * If a race created two issues for one skill, the oldest counts.
   */
  async listStarIssues(): Promise<StarIssue[]> {
    const found = new Map<string, StarIssue>();
    for (let page = 1; page <= 20; page++) {
      const issues = await this.call<
        {
          number: number;
          body: string | null;
          pull_request?: unknown;
          locked?: boolean;
          reactions?: Record<string, number>;
        }[]
      >(
        'GET',
        `/issues?labels=${STAR_LABEL}&state=open&sort=created&direction=asc&per_page=100&page=${page}`,
      );
      for (const i of issues) {
        const name = STAR_MARKER_RE.exec(i.body ?? '')?.[1];
        if (!name || i.pull_request || found.has(name)) continue;
        found.set(name, {
          name,
          issue: i.number,
          count: i.reactions?.[STAR_REACTION] ?? 0,
          locked: !!i.locked,
        });
      }
      if (issues.length < 100) break;
    }
    return [...found.values()];
  }

  /**
   * Opens a skill's tracking issue (once, on its first star). It is not locked: GitHub refuses
   * reactions made through an app on a locked issue. If someone else opened one at the same
   * moment, the older one is kept.
   */
  async createStarIssue(name: string): Promise<number> {
    try {
      await this.call('POST', '/labels', {
        name: STAR_LABEL,
        color: 'e3b341',
        description: 'Team Skills Hub: stars for a skill (one 👍 per person)',
      });
    } catch (e) {
      if (!(e instanceof GitHubError) || e.status !== 422) throw e; // 422: the label exists
    }
    const created = await this.call<{ number: number }>('POST', '/issues', {
      title: `★ ${name}`,
      body: [
        `Stars for the skill **${name}** in Team Skills Hub.`,
        '',
        'Star or unstar it from the skill page in the app. Each 👍 reaction on this issue is one',
        'star. Please do not close or edit this issue.',
        '',
        starMarker(name),
      ].join('\n'),
      labels: [STAR_LABEL],
    });
    const oldest = (await this.listStarIssues()).find((x) => x.name === name);
    if (oldest && oldest.issue !== created.number) {
      await this.call('PATCH', `/issues/${created.number}`, {
        state: 'closed',
        state_reason: 'not_planned',
      });
      return oldest.issue;
    }
    return created.number;
  }

  /** Unlocks a tracking issue locked by an earlier version of the app, so it accepts stars again. */
  async unlockIssue(issue: number): Promise<void> {
    await this.call('DELETE', `/issues/${issue}/lock`);
  }

  /** Who starred a skill (everyone with a 👍 reaction on its tracking issue). */
  async listStars(issue: number): Promise<Star[]> {
    const out: Star[] = [];
    for (let page = 1; page <= 50; page++) {
      const reactions = await this.call<{ id: number; user: { login: string } | null }[]>(
        'GET',
        `/issues/${issue}/reactions?content=${encodeURIComponent(STAR_REACTION)}&per_page=100&page=${page}`,
      );
      for (const r of reactions) if (r.user) out.push({ login: r.user.login, reactionId: r.id });
      if (reactions.length < 100) break;
    }
    return out;
  }

  /** Stars a skill as the token's owner. Starring twice is harmless (GitHub keeps one reaction). */
  async addStar(issue: number): Promise<void> {
    await this.call('POST', `/issues/${issue}/reactions`, { content: STAR_REACTION });
  }

  /** Removes the token owner's star; nothing happens if they had none. */
  async removeStar(issue: number, login: string): Promise<void> {
    const mine = (await this.listStars(issue)).find(
      (s) => s.login.toLowerCase() === login.toLowerCase(),
    );
    if (mine) await this.call('DELETE', `/issues/${issue}/reactions/${mine.reactionId}`);
  }

  // ------------------------------------------------------------------ comments

  /** The PR's conversation, oldest first (not comments on lines of the diff). */
  async listComments(pr: number): Promise<PullRequestComment[]> {
    // GraphQL, because REST does not say whether a comment is resolved.
    const [owner, name] = this.settings().repo.split('/');
    const out: PullRequestComment[] = [];
    let after: string | null = null;
    do {
      const data: CommentsPage = await this.graphql<CommentsPage>(COMMENTS_QUERY, {
        owner,
        name,
        number: pr,
        after,
      });
      const page = data.repository?.pullRequest?.comments;
      if (!page) throw new GitHubError(`Pull request #${pr} was not found`, 404);
      for (const c of page.nodes) {
        out.push({
          id: Number(c.fullDatabaseId),
          nodeId: c.id,
          login: c.author?.login ?? 'ghost', // GitHub's name for deleted accounts
          bot: c.author?.__typename === 'Bot',
          ...splitReply(c.body),
          resolved: c.isMinimized,
          createdAt: c.createdAt,
          url: c.url,
        });
      }
      after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
    } while (after);
    return out;
  }

  /** Comments on the PR as the token's owner; `replyTo` puts it in that comment's thread. */
  async addComment(pr: number, text: string, replyTo: number | null): Promise<PullRequestComment> {
    const c = await this.call<{
      id: number;
      node_id: string;
      body: string | null;
      html_url: string;
      created_at: string;
      user: { login: string; type?: string } | null;
    }>('POST', `/issues/${pr}/comments`, {
      body:
        replyTo === null ? text : `${text}\n\n<!-- team-skills-hub:reply-to:${replyTo} -->`,
    });
    return {
      id: c.id,
      nodeId: c.node_id,
      login: c.user?.login ?? 'ghost',
      bot: c.user?.type === 'Bot',
      ...splitReply(c.body ?? ''),
      resolved: false,
      createdAt: c.created_at,
      url: c.html_url,
    };
  }

  /** Marks a comment as resolved on GitHub (which hides it there), or shows it again. */
  async setCommentResolved(nodeId: string, resolved: boolean): Promise<void> {
    await this.graphql(
      resolved
        ? 'mutation($id: ID!) { minimizeComment(input: { subjectId: $id, classifier: RESOLVED }) { clientMutationId } }'
        : 'mutation($id: ID!) { unminimizeComment(input: { subjectId: $id }) { clientMutationId } }',
      { id: nodeId },
    );
  }

  /** Comments the reviewer's feedback on the PR and closes it. */
  async reject(pr: GitHubPullRequest, reviewer: string, comment: string): Promise<void> {
    await this.call('POST', `/issues/${pr.number}/comments`, {
      body: `Rejected by ${reviewer} in Team Skills Hub:\n\n${comment}`,
    });
    await this.call('PATCH', `/pulls/${pr.number}`, { state: 'closed' });
    await this.deleteBranch(pr.branch);
  }

  /** Best effort: a leftover branch is harmless. */
  private async deleteBranch(branch: string): Promise<void> {
    try {
      await this.call('DELETE', `/git/refs/heads/${branch}`);
    } catch {
      /* ignore */
    }
  }

  private call<T = unknown>(method: string, path: string, body?: unknown, raw = false): Promise<T> {
    return this.request<T>(method, `${this.api}/repos/${this.settings().repo}${path}`, body, raw);
  }

  /** GraphQL reports most failures in the body of a 200 answer. */
  private async graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    const res = await this.request<{ data?: T | null; errors?: { message: string }[] }>(
      'POST',
      `${this.api}/graphql`,
      { query, variables },
    );
    if (res.errors?.length || !res.data)
      throw new GitHubError(
        `GitHub: ${res.errors?.map((e) => e.message).join('; ') || 'empty answer'}`,
      );
    return res.data;
  }

  /** Renews an expiring "Sign in with GitHub" token a minute before it runs out. */
  private refreshing: Promise<void> | null = null;

  protected async ensureFreshToken(): Promise<void> {
    if (this.tokenProvider) {
      const token = await this.tokenProvider();
      if (token !== this.settings().token) this.settings.set({ ...this.settings(), token });
      return;
    }
    const s = this.settings();
    if (!s.expiresAt || Date.now() < s.expiresAt - 60_000) return;
    if (!s.refreshToken || !GITHUB_CLIENT_ID) {
      throw new GitHubError('Your GitHub sign-in has expired. Sign out and sign in again.', 401);
    }
    this.refreshing ??= deviceFlow
      .refresh(GITHUB_CLIENT_ID, s.refreshToken)
      .then((t) => this.save({ repo: s.repo, ...t }))
      .catch(() => {
        throw new GitHubError('Your GitHub sign-in has expired. Sign out and sign in again.', 401);
      })
      .finally(() => (this.refreshing = null));
    await this.refreshing;
  }

  private async request<T = unknown>(
    method: string,
    url: string,
    body?: unknown,
    raw = false,
  ): Promise<T> {
    await this.ensureFreshToken();
    const { repo, token } = this.settings();
    const path = url.replace(`${this.api}/repos/${repo}`, '') || '/';
    let res: Response;
    try {
      res = await fetch(url, {
        method,
        // GitHub marks API responses cacheable for 60 s; a cached branch head or merge status
        // is stale right after we push, so always ask GitHub.
        cache: 'no-store',
        headers: {
          Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (e) {
      throw new GitHubError(`Cannot reach GitHub (${(e as Error).message})`);
    }
    if (!res.ok) {
      const detail =
        ((await res.json().catch(() => null)) as { message?: string } | null)?.message ??
        res.statusText;
      const hint =
        res.status === 401
          ? ' (sign out and sign in again)'
          : res.status === 403 || res.status === 404
            ? ` (token needs access to ${repo})`
            : '';
      throw new GitHubError(
        `GitHub ${method} ${path} failed: ${res.status} ${detail}${hint}`,
        res.status,
      );
    }
    if (res.status === 204) return null as T;
    return (raw ? await res.text() : await res.json()) as T;
  }
}

export const github = new GitHubClient();
