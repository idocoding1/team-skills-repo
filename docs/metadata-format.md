# Marketplace metadata format

`SKILL.md` stays a plain [Agent Skills](https://agentskills.io/specification) file. It holds
only spec fields (`name`, `description`, optional `license`, `compatibility`, `metadata`,
`allowed-tools`). Unknown frontmatter fields are rejected, so no proprietary marketplace
fields leak into skills that get installed into Claude Code or Codex.

Categorization, compatibility claims, versioning and ownership live in a separate file per
skill in the approved skills repository:

```yaml
# skills-repo/metadata/<name>.yaml
name: sql-style-guide          # must equal SKILL.md name and the folder name
version: 1.1.0                 # semantic version, MAJOR.MINOR.PATCH; must increase
scope: project                 # global, or project (then `project` names one from team.json)
project: El Al                 # only when scope is project
category: Backend
framework: General
technology: SQL
use_case: Code Review
tags: [database, sql]          # short words (up to 40 characters each), sorted
clients: [claude, codex]       # which AI clients the author declares support for
owner: alice                   # submitting user
changelog: Added naming rules  # optional
```

Uploads supply these values as form fields. The engine (`src/app/mocks/mock-db.ts`) validates them:
one-line fields are plain text up to 100 characters, the changelog up to 2000, and no field may
contain control characters (they could add keys to the YAML). `metadataYaml` in
`src/app/core/github.ts` writes the file on the submission branch, quoting values where needed, and
`owner` is always the signed-in submitter.

## Approval records

```json
// skills-repo/approvals/<name>/<version>.json
{
  "skill": "sql-style-guide",
  "version": "1.1.0",
  "content_hash": "sha256:…",
  "submission_id": 9,
  "submitted_by": "alice",
  "approved_by": "bob",
  "approved_at": "2026-11-10T12:00:00+00:00",
  "comment": "Looks good"
}
```

## Approved skills repository layout

```
skills-repo/
├── .gitattributes            * -text  (byte-for-byte storage → stable hashes)
├── README.md
├── team.json                 leads, members, projects
├── skills/<name>/            the skill exactly as installed (SKILL.md, scripts/, references/, assets/)
├── metadata/<name>.yaml      marketplace metadata of the latest published version
└── approvals/<name>/<v>.json one approval record per published version
```

Stars are not files: each skill's stars are 👍 reactions on one open, unlocked issue titled
`★ <name>`, labelled `skill-stars`, whose body contains `<!-- team-skills-hub:stars:<name> -->`.

Each publication is one squash-merged pull request: `Publish <name> v<version>`, with
`Content-Hash`, `Submission` and `Approved-By` lines in the commit body. `team.json` at the root lists
the Team Leads, members and projects. Older versions remain available
from their own commits.

## Upload ZIP format

```
my-skill.zip
└── my-skill/                 exactly one top-level folder, named like SKILL.md `name`
    ├── SKILL.md              required
    ├── scripts/              optional
    ├── references/           optional
    └── assets/               optional
```

Refused: absolute paths, `..`, backslashes, symlinks/special files, encrypted entries,
hidden files inside the skill, duplicate entries, non-UTF-8 text files, file types outside
the allowlist (for example `.exe`, `.so`, nested archives), more than 200 files, files over
2 MB, more than 20 MB uncompressed, uploads over 5 MB, and suspicious compression ratios
(`src/app/mocks/zip.ts`; the same limits apply in both modes).
`__MACOSX/`, `.DS_Store` and `Thumbs.db` entries are ignored.
