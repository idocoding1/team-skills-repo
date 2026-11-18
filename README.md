# Team Skills Hub — Angular frontend

Marketplace for reviewed AI agent skills (Claude Code and Codex). There is no backend: the app runs
in the browser and reads and writes everything in the GitHub skills repository. Users sign in with
GitHub; what they see comes from that repository only (no demo data is shipped).

```bash
npm install
npm start          # http://localhost:3000
npm run test:ci    # Vitest unit tests (app)
npm run test:server  # server tests
npm run dev        # app + local API (server mode, needs .env)
npm run build
```

Angular 22 standalone app: signals, Tailwind CSS v4 (`src/styles.css`), English/Hebrew with RTL.

## Where the data comes from

| Screen | Source in the skills repository |
|---|---|
| Explore, skill pages, Projects, dashboard counts | `main`: `metadata/*.yaml`, `skills/**`, `approvals/**` |
| Pending approvals (Team Leads) | open `submit/…` pull requests |
| My submissions | your own `submit/…` pull requests: open = pending, merged = published, closed = rejected (with the reviewer's comment) |
| Activity feed | the same pull requests |
| Who is a Team Lead or member, project list | `team.json` (`leads`, `members`, `projects`) |

Employees see the catalog and their own submissions; Team Leads also see everyone's submissions and
the approval queue. The app re-reads GitHub at most every 10 seconds, and on every visit to
Pending approvals.

## How it is built

`app.config.ts` replaces Angular's `HttpBackend` with `MockApiBackend`, so pages make normal
`/api/...` calls that are answered in the browser by `mocks/mock-db.ts`, which fills itself from
GitHub (`core/github.ts`) and applies the review rules.

| File | Purpose |
|---|---|
| `core/github.ts` | GitHub client: sign-in check, team.json, catalog from `main`, submission PRs, open/approve/merge/reject |
| `core/github-auth.ts` | "Sign in with GitHub" (OAuth device flow) |
| `mocks/mock-db.ts` | In-browser API: catalog search/facets, skill detail, submissions, approve/reject/retry, stats |
| `mocks/skill-format.ts` | SKILL.md validation + Claude Code / Codex compatibility checks |
| `mocks/zip.ts`, `core/zip-writer.ts` | Read uploaded ZIPs; build ZIPs for Download |
| `mocks/fixtures.ts` | Demo data used **only by the unit tests** (not in the app bundle) |

## Backend (server mode)

`server/` is an Express API that runs as one Netlify Function at `/api/*` on the same site and URL.
It answers the same `/api` calls as the browser-only mode, with the same engine (`mocks/mock-db.ts`),
but:

- **Sign-in and sessions:** the server runs "Sign in with GitHub", checks write access and
  `team.json`, and keeps the GitHub token in an encrypted, HTTP-only cookie (`server/session.ts`).
  The browser never holds a token. Tokens are renewed automatically; someone removed from
  `team.json` loses access within a minute.
- **Approvals:** approve and reject check the Team Lead role on the server, and the merge or close is
  done by the GitHub App itself (`server/github-app.ts`), so the ruleset on `main` can require approvals
  and let only the app bypass them (see the skills repo's `protect-main-with-backend.json`).
- **Submissions:** validated on the server (format, path traversal, symlinks, file-type allowlist,
  200 files, 2 MB per file, 20 MB unpacked) and opened as a PR by the signed-in user.
- **Catalog:** read once per instance and re-read only when `main` changes; `GET /api/skills/<name>/download`
  returns the skill as a ZIP.

### Turning it on

1. On the GitHub App's settings page: note the **App ID**, and under **Private keys** click
   **Generate a private key** (a `.pem` file downloads).
2. Netlify → Site configuration → **Environment variables**, add (names in `.env.example`):
   `SKILLS_REPO`, `GITHUB_CLIENT_ID`, `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY` (the whole `.pem`),
   `SESSION_SECRET` (32+ random characters).
3. In `src/index.html` set `window.TEAM_SKILLS_BACKEND = true`.
4. Deploy from Git (Netlify must build: functions are not included in a drag-and-drop deploy).
5. Check `https://<site>/api/health` returns `"backend": true`, sign in, approve a test submission.
6. Then apply the stricter ruleset (approvals required, only the app may bypass).

Setting `TEAM_SKILLS_BACKEND = false` returns to the browser-only mode.

### Running it locally

```bash
cp .env.example .env   # fill in the App ID, private key and a session secret
npm run dev            # API on :8787 and the app on :3000 (ng serve proxies /api)
npm run test:server    # server tests (Node), alongside npm run test:ci
```

### GitHub sync (skills repository)

**Sign in with GitHub.** Users sign in with their own GitHub username and password on github.com;
nobody creates or pastes a token. Setup, once per team: register a GitHub App (Settings → Developer
settings → GitHub Apps), enable **Device Flow**, turn the webhook off, give it **Contents** and
**Pull requests**: read and write, and install it on the skills repository only. Put its public
**Client ID** in `window.TEAM_SKILLS_GITHUB_CLIENT_ID` and the repository in
`window.TEAM_SKILLS_GITHUB_REPO` (both in `src/index.html`). Signing in uses the OAuth device flow:
GitHub asks the user to log in and approve a short code, and the app receives an 8-hour token that it
keeps in localStorage and renews automatically (`src/app/core/github-auth.ts`). No client secret is
used anywhere.
GitHub's `/login/*` endpoints block browser calls (CORS), so `ng serve` proxies them to github.com
(`proxy.conf.json`); a hosted build needs the same two proxy rules.

**Sign-in page.** On first visit the app shows a sign-in page (`src/app/auth/sign-in`). After GitHub
approval it checks the account can write to the repository and is listed in `team.json` before
letting the user in. **Continue in demo mode** skips GitHub and uses the role switcher. The header's
sign-out button (or **Leave demo mode**) returns to the sign-in page. Session state lives in
`src/app/core/session.ts`.

Once signed in, the mock API mirrors the review flow onto real pull requests (`src/app/core/github.ts`):

- **Submit** commits `skills/<name>/**` and `metadata/<name>.yaml` to a `submit/<name>-v<version>-…`
  branch and opens a PR. If GitHub fails, nothing is stored.
- **Approve** adds `approvals/<name>/<version>.json` and squash-merges the PR as
  `Publish <name> v<version>`; the merge commit is the version's commit. A failed merge leaves the
  submission `publish_failed`, and **Retry** tries again.
- **Reject** comments the reason on the PR and closes it.

**Identity and roles.** The signed-in GitHub account is the user (the demo role switcher is hidden) and `team.json` at the root of the skills repository sets roles:

```json
{ "leads": ["idocoding1"], "members": ["teammate-login"] }
```

Leads review (their own submissions too); everyone else submits. **Approve** submits a GitHub PR
approval before merging. GitHub never lets a PR's author approve it, so for a lead's own submission
the app merges without one, which needs the skills repo's ruleset to let repository admins bypass it
for pull requests (see `.github/rulesets/protect-main.json` there). Add each teammate as a repository collaborator so they can
open PRs. If sign-in fails after a reload, the error page offers **Sign out**.

**Submissions come from GitHub.** Pending approvals and My submissions read the open `submit/…`
pull requests (skill files, metadata, and any approval record already on the branch), so a reload
or a teammate's upload shows up with no extra step, and **Approve** merges that PR. A PR that
already has an approval record but is not merged shows as *Git publish failed*; **Retry** merges it.
A new upload for a skill that already has an open PR is refused. The catalog still comes from the
mock. Fixture submissions have no PR and are approved locally.

### Hosting one shared URL (Netlify)

The app needs no server of its own, only somewhere that serves the files and forwards GitHub's two
sign-in calls (browsers cannot call them directly). `public/_redirects` does both on Netlify and is
copied into every build; `netlify.toml` holds the build settings.

- **Quick:** `npm run build`, then drag `dist/frontend/browser` onto https://app.netlify.com/drop.
- **Automatic:** in Netlify, *Add new site → Import an existing project*, pick this repository; every
  push to `main` redeploys.

Everyone opens the same URL and signs in with GitHub. Each person still needs to be a collaborator on
the skills repository and listed in its `team.json`.

### Switching to a real backend

Set `window.TEAM_SKILLS_USE_MOCKS = false` in `src/index.html` and point
`window.TEAM_SKILLS_API_URL` at the API.

### Not mocked

- The `team-skills` CLI commands shown in the install instructions need the real backend.
  **Download ZIP** works without it: the browser packages the skill's files itself
  (`src/app/core/zip-writer.ts`).

## Layout

Feature folders, one component per folder, Angular's classic naming
(`name.component.ts` + `name.component.html`, class `NameComponent`; services `name.service.ts`).
Specs sit next to the file they test.

```
src/app/
├── app.component.ts/.html     shell: sidebar, top bar, router outlet
├── app.config.ts, app.routes.ts
├── core/                      api, models, role / theme / i18n services, UI strings
├── layout/role-switcher/
├── dashboard/
├── catalog/                   explore, skill-detail, skill-card, install-instructions
├── projects/
├── submissions/               submit, my-submissions, submission-detail (also the review page), submission-table
├── review/                    approvals queue, diff-viewer, diff/diff.utils.ts (diff engine)
├── settings/
├── shared/                    reusable UI: icon, tabs, markdown, file-browser, badges, hash, page-header, error-box…
└── mocks/                     in-memory API (see above)
```

`docs/` holds the original architecture notes; `samples/` has skill ZIPs for the Submit page.
