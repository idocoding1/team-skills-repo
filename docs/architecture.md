# Architecture

```
             Browser (Angular app)
                    │
     ┌──────────────┴───────────────┐
     │ server mode                  │ browser mode (fallback)
     ▼                              ▼
 /api/*  Netlify Function       MockApiBackend (in the browser)
 server/app.ts (Express)        answers the same /api/* calls
     │                              │
     └──────────► review engine ◄───┘
                  src/app/mocks/mock-db.ts
                  + skill-format.ts (SKILL.md checks), zip.ts (safe ZIP reading)
                        │
                        ▼
                  core/github.ts (GitHub REST API)
                        │
                        ▼
          GitHub skills repository: main, submit/… PRs, team.json
```

There is no database. Everything the app shows is read from the skills repository, and everything it
changes is a branch, a commit, a pull request, a comment, or a merge there.

## The parts

| Part | Files | Role |
|---|---|---|
| App | `src/app/**` | Angular pages. Every page calls `/api/...` through `HttpClient`, in both modes. |
| Review engine | `src/app/mocks/mock-db.ts` | Implements the whole `/api` contract: catalog search and facets, skill detail and download, submissions, approve / reject / retry, stats. Applies the review rules (roles, self-review, version ordering, one open PR per skill). |
| Checks | `src/app/mocks/skill-format.ts`, `src/app/mocks/zip.ts` | SKILL.md against the Agent Skills spec, compatibility checks, and ZIP limits (paths, symlinks, sizes, file types, compression ratio). |
| GitHub client | `src/app/core/github.ts` | Reads `team.json`, the catalog on `main` and the `submit/…` PRs; opens, approves, merges and closes PRs. Takes a token or a token provider, so the same code runs in the browser and on the server. |
| API | `server/app.ts` | Sign-in, sessions, rate limits and cross-site checks, then hands every other `/api` call to the engine. |
| Function wrapper | `netlify/functions/api.ts` | Runs the Express app as one Netlify Function (`serverless-http`). |

`src/app/mocks/` is named for its origin (an in-browser mock API); it now holds the production engine.

## Server mode

- **Sign-in.** `POST /api/auth/device` starts GitHub's device flow; the device code stays in an
  encrypted cookie (`tsh_device`). `POST /api/auth/poll` waits for the user's approval, checks that the
  account can write to the repository and is listed in `team.json`, then sets the session cookie.
- **Session.** `tsh_session` holds the user's login and GitHub tokens, sealed with AES-256-GCM using
  `SESSION_SECRET` (`server/session.ts`). It is `HttpOnly`, `SameSite=Lax`, `Secure` on https and
  limited to `/api`. The browser can neither read nor change it. The 8-hour GitHub token is renewed
  with its refresh token a minute before it expires.
- **Sign-out.** Clears both cookies. With `GITHUB_CLIENT_SECRET` set, it also revokes the GitHub
  token (`DELETE /applications/{client_id}/token`).
- **Two GitHub identities.**
  - The **user's token** opens the submission PR, so the submitter is its author.
  - The **GitHub App's installation token** (`server/github-app.ts`, renewed hourly) reads the
    catalog, approves, merges and closes. With the stricter ruleset on `main`, only the App can merge,
    so a published skill always went through the server's role checks.
- **Request checks.** Writes whose `Origin` is another site (or unparsable) get 403. Sign-in endpoints
  are rate-limited per client IP (`server/rate-limit.ts`; per function instance). Every response is
  `no-store`. Configuration errors are logged; visitors see only "not configured".
- **Stars.** `PUT` / `DELETE /api/skills/<name>/star`. The App opens the skill's tracking issue on
  its first star (label `skill-stars`, body marker `<!-- team-skills-hub:stars:<name> -->`; not locked,
  because GitHub refuses reactions made through an app on a locked issue, and one found locked is
  unlocked first);
  the 👍 reaction is added or removed with the user's own token, so GitHub records who starred.
  If two first stars race, the older issue wins and the newer one is closed.
- **Comments.** `GET` / `POST /api/submissions/<id>/comments`, and `PUT` / `DELETE
  …/comments/<comment>/resolved`, for the submitter and Team Leads. Read with the App's token on every
  request; posted and resolved with the user's own. A thread is a PR comment plus the comments that end
  with the marker `<!-- team-skills-hub:reply-to:<id> -->`; resolved = minimized on GitHub (GraphQL
  `minimizeComment`, classifier `RESOLVED`). Approve re-reads the comments and answers 409 while a
  thread is open, or 502 if they cannot be read. The comment `reject` posts is left out (it is shown as
  the decision), and a comment written like it is refused, because that text is how a rejection is
  read back.
- **Caching.** Each function instance reads the catalog once and re-reads it only when `main` moves;
  `team.json` is cached for a minute and star counts for 30 seconds. If star counts cannot be read
(for example the App lacks the Issues permission), the catalog still loads with the last known counts.

## Browser mode

`app.config.ts` replaces Angular's `HttpBackend` with `MockApiBackend`, which hands each `/api` call to
the same engine running in the browser. The user's GitHub token is kept in `localStorage` and does all
the work, including merging. Role checks run in the browser, so GitHub's ruleset on `main` is the real
protection. `public/_redirects` (Netlify) and `proxy.conf.json` (`ng serve`) forward GitHub's
`/login/*` endpoints, which browsers cannot call directly.

## Submission states

```
upload ──(ZIP, SKILL.md or form checks fail)──► refused (400/422, nothing stored)
   │
   ▼
pending (open PR) ──reject──► rejected (comment on the PR, PR closed)
   │
   └─approve─► approval record committed to the branch ──merge ok──► published (PR merged)
                                │
                                └─merge fails─► publish_failed ──retry──► published
```

A PR is read back as: open = pending, merged = published, closed without merge = rejected, open with
an approval record = publish failed.

## Publication

1. **Submit.** The engine checks the ZIP and the form, then commits `skills/<name>/**` and
   `metadata/<name>.yaml` to a new `submit/<name>-v<version>-<random>` branch and opens a PR. The
   commit body records the content hash and the submitter.
2. **Approve.** The engine checks the reviewer's role, the submission's state and that the version is
   newer than the published one. It commits `approvals/<name>/<version>.json` to the branch, submits a
   PR approval (except on a lead's own PR, which GitHub does not allow), and squash-merges as
   `Publish <name> v<version>` with `Content-Hash`, `Submission` and `Approved-By` lines in the body.
   The merge commit is that version's commit.
3. **Catalog.** Reads `metadata/*.yaml`, `skills/**` and `approvals/**` on `main`. Older versions stay
   available from their own commits.

## Content hash

`sha256` over the sorted list of `path NUL sha256(file) LF` entries (relative POSIX paths), written as
`sha256:<hex>`. It does not depend on timestamps, permissions, ZIP layout or operating system.

## Tests

| Command | Covers |
|---|---|
| `npm run test:ci` | App: engine, GitHub client, ZIP limits, diff, markdown sanitising, services, components |
| `npm run test:server` | API against a fake GitHub: sign-in, sessions, roles, uploads, and `security.spec.ts` (one attack per test) |
| `npm run lint` | ESLint for `src/` and `server/` |

CI (`.github/workflows/ci.yml`) runs all three and the production build.
