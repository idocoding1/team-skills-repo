# Architecture

```
 Browser (Angular, :3000)         team-skills CLI
        │  fetch + X-Demo-User          │  manifest + download
        ▼                               ▼
 ┌───────────────────────── FastAPI (:8000) ─────────────────────────┐
 │ api/routes.py   →  services/workflow.py (submit / review / publish)│
 │                    services/catalog.py  (search / detail / package)│
 │                    services/archive.py  (safe ZIP inspection)      │
 │                    services/skill_format.py (Agent Skills spec)    │
 │                    services/compatibility.py (static client checks)│
 │                    services/git_repo.py (subprocess git)           │
 └──────┬──────────────────────────┬──────────────────────┬──────────┘
        ▼                          ▼                      ▼
  SQLite (data/hub.db)   Private staging (data/staging)   skills-repo/ (Git)
```

The three parts are independent: the frontend only talks to the HTTP API, and the CLI only
uses two read endpoints (`/manifest`, `/download`) through the Python standard library.

## Data model

| Table | Purpose |
|---|---|
| `users`, `teams` | Demo identities (Employee / Team Lead) |
| `categories`, `tags`, `skill_tags` | Catalog classification |
| `skills` | Catalog entries. A row exists only once a version has been published. |
| `skill_versions` | One row per published version: version, content hash, Git commit SHA, metadata, compatibility report |
| `submissions` | Every upload: status, content hash, staging path, validation and compatibility results, file list |
| `approvals` | Every review decision (approved / rejected) with reviewer, comment, content hash and commit SHA |
| `audit_events` | Append-only log of uploads, refusals, approvals, rejections, publications and failures |

Schema changes are managed with Alembic (`backend/migrations`). Migrations are applied on
startup and by the seed command.

## Submission status machine

```
upload ──(archive or spec checks fail)──► refused (400/422, audited, nothing stored)
   │
   ▼
pending ──reject──► rejected
   │
   └─approve─► approved ──git ok──► published
                  │
                  └─git fails─► publish_failed ──retry──► published
pending ──staged content changed──► integrity_failed
```

## Publication flow

1. **Upload**: the ZIP is inspected in memory (paths, symlinks, sizes, ratio, types,
   single top-level folder). `SKILL.md` is validated against the Agent Skills spec and the
   marketplace metadata with Pydantic.
2. **Stage**: files are written with `O_EXCL` into `data/staging/<random>/<name>/`
   (directory mode 0700) and made read-only. The tree hash is recorded.
3. **Review**: Team Leads see the rendered instructions, every file, validation results
   and compatibility checks.
4. **Approve**: the API checks role, self-review, status and version ordering, re-hashes
   the staged files (mismatch → `integrity_failed`), saves the approval, **then** publishes.
5. **Publish**: under a process lock, refuses a dirty repository, copies the files to a
   temporary folder, re-verifies the hash, swaps it into `skills/<name>/`, writes
   `metadata/<name>.yaml` and `approvals/<name>/<version>.json`, and commits
   `Publish <name> v<version>` with the hash and approver in the commit body. On any error the
   working tree is restored to `HEAD`.
6. **Catalog**: a `skill_versions` row with the commit SHA is created and the skill's
   latest version is updated.

## Reading the catalog

Skill content is always read with `git show <commit>:skills/<name>/...` at the commit
recorded for that version, and its tree hash is checked against the approved hash before
it is served or packaged. Edits made directly in the skills repository working tree, or
later commits made outside the app, are never served as an approved version.

## Content hash

`sha256` over the sorted list of `path NUL sha256(file) LF` entries (relative POSIX paths).
Independent of timestamps, permissions, archive layout and OS. Implemented identically in
`backend/app/services/hashing.py` and `installer/team_skills/integrity.py`; a test keeps
them in sync.
