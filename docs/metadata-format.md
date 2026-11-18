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
category: Backend
framework: General
technology: SQL
use_case: Code Review
tags: [sql, database]          # lowercase, up to 12
clients: [claude, codex]       # which AI clients the author declares support for
owner: alice                   # submitting user
changelog: Added naming rules  # optional
```

Uploads supply these values as form fields; the backend validates them
(`backend/app/services/metadata.py`) and writes the YAML only at publication time.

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
├── skills/<name>/            the skill exactly as installed (SKILL.md, scripts/, references/, assets/)
├── metadata/<name>.yaml      marketplace metadata of the latest published version
└── approvals/<name>/<v>.json one approval record per published version
```

Each publication is one commit: `Publish <name> v<version>`, with `Content-Hash`,
`Submission` and `Approved-By` lines in the commit body. Older versions remain available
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
2 MB, more than 20 MB uncompressed, uploads over 5 MB, and suspicious compression ratios.
`__MACOSX/`, `.DS_Store` and `Thumbs.db` entries are ignored.
