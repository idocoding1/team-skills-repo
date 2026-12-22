# Team Skills Hub

An internal marketplace for reviewed AI agent skills (Claude Code and Codex). Team members submit
skills as ZIP files, Team Leads review and approve them, and approved skills are published to a
GitHub repository (the **skills repository**) that everyone installs from.

GitHub is the only data store: the catalog is the `main` branch of the skills repository, each
submission is a pull request, and approving one merges it. There is no database.

```bash
npm install
npm start              # the app on http://localhost:3000 (browser mode)
npm run dev            # the app and the API together (server mode; needs .env, see below)
npm run lint           # ESLint
npm run test:ci        # app tests (Vitest)
npm run test:server    # API tests, including the security tests
npm run build          # production build in dist/frontend/browser
npm run check:github   # checks .env against GitHub without printing secrets
```

Angular 22 standalone app with signals, Tailwind CSS v4 (`src/styles.css`), English and Hebrew
(right-to-left). The API is Express, deployed as one Netlify Function. Architecture:
[docs/architecture.md](docs/architecture.md).

## Two modes

The same review engine (`src/app/mocks/mock-db.ts`) runs in one of two places. The mode is set in
`src/index.html`:

| | **Server mode** (recommended) | **Browser mode** (fallback) |
|---|---|---|
| Setting | `window.TEAM_SKILLS_BACKEND = true` | `window.TEAM_SKILLS_BACKEND = false` |
| Where the engine runs | Netlify Function at `/api/*` | In the browser |
| GitHub token | Encrypted HTTP-only cookie; the browser never holds it | `localStorage` for up to 8 hours |
| Who merges approved PRs | The GitHub App | The Team Lead's own account |
| Where roles are checked | On the server, plus GitHub's ruleset | In the browser; GitHub's ruleset is the real guard |
| Needs | 5 server settings (below) | Only the public Client ID |

Use server mode in production. Browser mode is kept as a fallback (for example while the server
settings are being set up) and needs no server secrets.

## Where the data comes from

| Screen | Source in the skills repository |
|---|---|
| Explore, skill pages, Projects, dashboard counts | `main`: `metadata/*.yaml`, `skills/**`, `approvals/**` |
| Pending approvals (Team Leads) | open `submit/…` pull requests |
| My submissions | your own `submit/…` pull requests: open = pending, merged = published, closed = rejected (with the reviewer's comment) |
| Activity feed | the same pull requests |
| Comments on a submission | the comments on its pull request |
| Team Leads, members, project list | `team.json` at the repository root |
| Stars (★ on skill pages and cards, "Most starred" sort) | 👍 reactions on one tracking issue per skill, labelled `skill-stars` |

```json
{ "leads": ["idocoding1"], "members": ["teammate-login"], "projects": [{ "name": "El Al" }] }
```

Employees see the catalog and their own submissions. Team Leads also see everyone's submissions and
the approval queue, and can review their own submissions. Someone removed from `team.json` loses
access within a minute.

## The review flow

- **Submit** checks the ZIP and the form, commits `skills/<name>/**` and `metadata/<name>.yaml` to a
  `submit/<name>-v<version>-…` branch, and opens a pull request as the submitter. If GitHub fails,
  nothing is stored. A new upload for a skill that already has an open PR is refused.
- **Approve** adds `approvals/<name>/<version>.json` to the branch and squash-merges the PR as
  `Publish <name> v<version>`. If the merge fails the submission shows as *Git publish failed*, and
  **Retry** merges it.
- **Reject** posts the reviewer's comment on the PR and closes it.

## Comments

Every submission has a **Comments** tab, where its submitter and the Team Leads can discuss it. Each
comment starts a thread that people can reply in, and **every thread must be resolved before the
submission can be approved**. A thread is resolved (or reopened) by whoever started it or by a Team
Lead, so a submitter cannot dismiss a reviewer's comment. Rejecting does not need this.

Comments are ordinary comments on the submission's pull request, posted with the person's own GitHub
account. Resolving marks the comment as resolved on GitHub, which hides it there; hiding a comment on
github.com also counts. A comment written on github.com starts its own thread here. Comments by bots
are shown but never block approval. Comments on lines of the diff made on github.com are not shown.

## Stars

Like stars on GitHub: anyone on the team can star a skill (★ Star on its page) and unstar it again,
cards show the count, and Explore can sort by **Most starred**. A skill's first star opens a
tracking issue `★ <name>` in the skills repository (label `skill-stars`); each star is one person's 👍
reaction on it, made with their own GitHub account, so there is one per person and no commits. Counts
are re-read every 30 seconds. Do not close, edit or lock these issues (GitHub refuses reactions made
through an app on a locked issue; the app unlocks one it finds locked).

Formats (ZIP layout, metadata, approval records, limits): [docs/metadata-format.md](docs/metadata-format.md).
Compatibility checks: [docs/compatibility.md](docs/compatibility.md).

## Setting up GitHub (once per team)

1. **Skills repository.** Create it with a `team.json` (above) and protect `main` with the ruleset
   in that repository (`.github/rulesets/`). Add each teammate as a collaborator so they can open PRs.
2. **GitHub App.** GitHub → Settings → Developer settings → GitHub Apps → New:
   - enable **Device Flow**, turn the webhook off;
   - permissions: **Contents**, **Pull requests** and **Issues** (for stars), read and write;
   - install it on the skills repository only.
3. In `src/index.html`, set `window.TEAM_SKILLS_GITHUB_REPO` (`owner/repo`) and
   `window.TEAM_SKILLS_GITHUB_CLIENT_ID` (the App's public Client ID, `Iv…`).

If the App was created before stars existed, add **Issues: read and write** on its settings page
(Permissions & events), then accept the new permission on the installation (Settings → Integrations
→ GitHub Apps on the skills repository). Until then, skills show 0 stars and starring fails with a
GitHub permission error; everything else keeps working.

That is enough for browser mode. Users sign in with their own GitHub account through the device
flow: GitHub shows a short code to approve, and nobody creates or pastes a token.

## Turning on server mode

1. On the GitHub App's settings page:
   - note the **App ID**;
   - under **Private keys**, click **Generate a private key** (a `.pem` file downloads);
   - under **Client secrets**, click **Generate a new client secret** (recommended: with it,
     signing out revokes the user's GitHub token immediately).
2. In Netlify → Site configuration → **Environment variables**, add the names in `.env.example`:

   | Name | Value |
   |---|---|
   | `SKILLS_REPO` | `owner/repo` of the skills repository |
   | `GITHUB_CLIENT_ID` | the App's Client ID (`Iv…`) |
   | `GITHUB_APP_ID` | the App ID (a number) |
   | `GITHUB_APP_PRIVATE_KEY` | the whole `.pem`; one line with `\n` between lines also works |
   | `SESSION_SECRET` | 32+ random characters; changing it signs everyone out |
   | `GITHUB_CLIENT_SECRET` | optional, recommended (see above) |

3. In `src/index.html`, set `window.TEAM_SKILLS_BACKEND = true`.
4. Deploy from Git. Netlify must build the site: a drag-and-drop deploy does not include functions.
5. Check that `https://<site>/api/health` returns `"backend": true`, then sign in and approve a
   test submission.
6. Apply the stricter ruleset in the skills repository (`protect-main-with-backend.json`): approvals
   required, and only the GitHub App may bypass them.

To go back to browser mode, set `TEAM_SKILLS_BACKEND = false` and deploy again.

### Running server mode locally

```bash
cp .env.example .env    # fill it in; never commit it (.gitignore keeps it out)
npm run check:github    # optional: checks the App ID, private key and installation
npm run dev             # API on :8787, app on :3000 (ng serve forwards /api to the API)
```

## Hosting (Netlify)

`netlify.toml` holds the build settings and security headers. `public/_redirects` routes `/api/*` to
the function, forwards GitHub's two sign-in endpoints (browsers cannot call them directly), and
serves the app for every other path. In Netlify: *Add new site → Import an existing project* and
pick this repository; every push to `main` redeploys. CI (`.github/workflows/ci.yml`) runs lint,
tests and the build on every push and pull request; require it to pass before merging to `main`.

Everyone uses the same URL and signs in with GitHub. Each person must be a collaborator on the
skills repository and listed in its `team.json`.

## Layout

Feature folders, one component per folder, Angular's classic naming
(`name.component.ts` + `name.component.html`, class `NameComponent`; services `name.service.ts`).
Tests sit next to the file they test.

```
server/                        Express API: app.ts (routes), session.ts (cookie), github-app.ts
                               (App token), rate-limit.ts, config.ts; *.spec.ts are its tests
netlify/functions/api.ts       wraps the API as a Netlify Function
src/app/
├── app.component.ts/.html     shell: sidebar, top bar, router outlet
├── app.config.ts, app.routes.ts
├── auth/sign-in/              "Sign in with GitHub" page
├── core/                      GitHub client (github.ts), sign-in (github-auth.ts, server-auth.ts),
│                              api, models, role / theme / i18n services, UI strings (messages.ts)
├── mocks/                     the review engine (mock-db.ts), SKILL.md checks (skill-format.ts),
│                              ZIP reading (zip.ts), test data (fixtures.ts, tests only)
├── dashboard/, projects/, settings/
├── catalog/                   explore, skill-detail, skill-card, install-instructions
├── submissions/               submit, my-submissions, submission-detail (also the review page),
│                              submission-comments
├── review/                    approvals queue, diff-viewer, diff engine
└── shared/                    reusable UI: icon, tabs, markdown, file-browser, badges…
samples/                       ZIPs to try on the Submit page (valid and deliberately invalid)
```

Despite its name, `src/app/mocks/` holds the production engine; it is due to be renamed.

## Known gaps

- The install panel on a skill's page shows `team-skills install …` commands, but that CLI is not
  part of this repository. **Download ZIP** works in both modes (`core/zip-writer.ts` in the browser,
  `GET /api/skills/<name>/download` on the server).
