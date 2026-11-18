import { AuditEvent, SkillDetail, SubmissionDetail, User } from '../core/models';

export interface ProjectDef {
  name: string;
  description: string | null;
}

export interface MockFixtures {
  /** The projects a skill can belong to; Submit only accepts these. */
  projects: ProjectDef[];
  users: User[];
  health: { status: string; skills_repo: string };
  /** Every published version of every skill, as GET /api/skills/:name?version= returned it. */
  skills: Record<string, SkillDetail[]>;
  /** File contents keyed by `${name}@${version}`, then by relative path. */
  skillFiles: Record<string, Record<string, string>>;
  submissions: SubmissionDetail[];
  /** File contents keyed by submission id, then by relative path. */
  submissionFiles: Record<string, Record<string, string>>;
  audit: AuditEvent[];
  headCommit: string;
}

export const FIXTURES: MockFixtures = {
  "projects": [
    {
      "name": "El Al",
      "description": "El Al Airlines website"
    },
    {
      "name": "Applied",
      "description": null
    },
    {
      "name": "Isortel",
      "description": null
    },
    {
      "name": "Petah Tikva Municipality",
      "description": "Municipal CRM on Microsoft Dynamics 365"
    },
    {
      "name": "Ashtrom Industries",
      "description": "CRM on Microsoft Dynamics 365"
    },
    {
      "name": "A.L. Filter",
      "description": "Salesforce CRM"
    },
    {
      "name": "Econergy",
      "description": "Data solutions"
    }
  ],
  "users": [
    {
      "id": 1,
      "username": "alice",
      "display_name": "Alice Cohen (Employee)",
      "role": "employee"
    },
    {
      "id": 2,
      "username": "dana",
      "display_name": "Dana Levi (Employee)",
      "role": "employee"
    },
    {
      "id": 3,
      "username": "bob",
      "display_name": "Bob Mizrahi (Team Lead)",
      "role": "team_lead"
    }
  ],
  "health": {
    "status": "ok",
    "skills_repo": "(mock) in-memory skills repository"
  },
  "skills": {
    "dockerfile-review": [
      {
        "name": "dockerfile-review",
        "description": "Reviews Dockerfiles and container build configuration for security, image size, build cache efficiency, reproducibility, and runtime correctness. Use when the user shares a Dockerfile or .dockerignore, asks why an image is large or slow to build, or wants a container hardened before deployment.",
        "scope": "project",
        "project": "Isortel",
        "category": "DevOps",
        "framework": "Docker",
        "technology": "Docker",
        "use_case": "Code Review",
        "tags": [
          "containers",
          "docker",
          "image-size",
          "security"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "version": "1.0.0",
        "status": "approved",
        "content_hash": "sha256:78e90d6fc0c3b73cfe2f7b988d6e2a7a8e87779c67c2c4ff4e79ca5c8f238993",
        "commit_sha": "f02e5fcf77c9cff1c089c8324602a9789301fcbb",
        "published_at": "2026-11-01T17:14:25.598951Z",
        "portable": true,
        "client_status": {
          "claude": "verified_static",
          "codex": "verified_static"
        },
        "selected_version": "1.0.0",
        "skill_md": "---\nname: dockerfile-review\ndescription: Reviews Dockerfiles and container build configuration for security, image size, build cache efficiency, reproducibility, and runtime correctness. Use when the user shares a Dockerfile or .dockerignore, asks why an image is large or slow to build, or wants a container hardened before deployment.\nlicense: MIT\n---\n\n# Dockerfile Review\n\nReview a Dockerfile line by line and produce prioritized, actionable findings with a\ncorrected Dockerfile when changes are substantial.\n\n## Inputs to collect\n\n- The Dockerfile and `.dockerignore` (if `.dockerignore` is missing, that is a finding).\n- The application language and how it is started.\n- Whether the image runs in production, CI, or local development only.\n\nIf any of these are unknown, state the assumption you are making.\n\n## Checklist\n\n### Security (blocker / major)\n\n- **Runs as root.** The final stage should switch to a non-root user (`USER app` or a\n  numeric UID). Files the app needs to write must be owned by that user.\n- **Secrets in the image.** No API keys, tokens, `.env` files, or private keys copied in\n  or passed through `ARG`/`ENV`. Build-time secrets should use the builder's secret mount\n  feature, not build arguments, because build arguments are recorded in image history.\n- **Unpinned or untrusted base images.** Base images should come from an official or\n  internal trusted registry and be pinned to a specific version tag; pin by digest for\n  production images.\n- **Unnecessary tools in the runtime image.** Compilers, package managers, `curl`, and\n  shells in the final stage increase attack surface. Use a multi-stage build and a slim or\n  distroless runtime base where practical.\n- **Remote downloads without verification.** `curl | sh` or downloading binaries without\n  checksum verification.\n\n### Image size (major / minor)\n\n- Use multi-stage builds: compile or install dependencies in a builder stage, copy only\n  artifacts into the runtime stage.\n- Combine package installation and cache cleanup in the same `RUN` layer\n  (for example `apt-get install --no-install-recommends ... && rm -rf /var/lib/apt/lists/*`).\n- Disable package manager caches (`pip install --no-cache-dir`, `npm ci` followed by\n  removing dev dependencies or using a production install).\n- Ensure `.dockerignore` excludes `.git`, `node_modules`, virtual environments, build\n  output, test data, and local environment files.\n\n### Build cache efficiency (minor)\n\n- Copy dependency manifests (`package.json` and lockfile, `requirements.txt`,\n  `pyproject.toml` and lockfile, `go.mod`/`go.sum`) and install dependencies **before**\n  copying the rest of the source, so code changes do not invalidate the dependency layer.\n- Order instructions from least to most frequently changing.\n- Avoid `COPY . .` early in the file.\n\n### Reproducibility (minor)\n\n- Use lockfiles and deterministic install commands (`npm ci`, `pip install -r` with\n  pinned versions, `go mod download`).\n- Pin versions of OS packages that matter for behavior.\n- Avoid `latest` tags anywhere.\n\n### Runtime correctness (major / minor)\n\n- Use exec form for `CMD`/`ENTRYPOINT` (`[\"node\", \"server.js\"]`) so the process receives\n  signals and shuts down gracefully. Shell form wraps the process in a shell that does not\n  forward signals.\n- Ensure only one main process, or use a minimal init (`--init` or `tini`) if the app spawns\n  children.\n- Declare `EXPOSE` for documentation and add a `HEALTHCHECK` when the orchestrator does not\n  provide its own health probes.\n- Set `WORKDIR` explicitly instead of `cd` in `RUN` instructions.\n- Language-specific settings: for Python, `PYTHONDONTWRITEBYTECODE=1` and\n  `PYTHONUNBUFFERED=1`; for Node.js, `NODE_ENV=production`.\n\n## Output format\n\n```\n## Summary\n<image purpose, overall risk level, biggest win>\n\n## Findings\n| # | Severity | Line | Issue | Fix |\n|---|----------|------|-------|-----|\n\n## Suggested Dockerfile\n<full corrected Dockerfile, only if there are 3+ findings or any blocker>\n\n## Expected impact\n<size, build time, and security improvements, stated as estimates>\n```\n\nDo not claim exact size reductions without building the image; label estimates as\nestimates.\n",
        "body": "\n# Dockerfile Review\n\nReview a Dockerfile line by line and produce prioritized, actionable findings with a\ncorrected Dockerfile when changes are substantial.\n\n## Inputs to collect\n\n- The Dockerfile and `.dockerignore` (if `.dockerignore` is missing, that is a finding).\n- The application language and how it is started.\n- Whether the image runs in production, CI, or local development only.\n\nIf any of these are unknown, state the assumption you are making.\n\n## Checklist\n\n### Security (blocker / major)\n\n- **Runs as root.** The final stage should switch to a non-root user (`USER app` or a\n  numeric UID). Files the app needs to write must be owned by that user.\n- **Secrets in the image.** No API keys, tokens, `.env` files, or private keys copied in\n  or passed through `ARG`/`ENV`. Build-time secrets should use the builder's secret mount\n  feature, not build arguments, because build arguments are recorded in image history.\n- **Unpinned or untrusted base images.** Base images should come from an official or\n  internal trusted registry and be pinned to a specific version tag; pin by digest for\n  production images.\n- **Unnecessary tools in the runtime image.** Compilers, package managers, `curl`, and\n  shells in the final stage increase attack surface. Use a multi-stage build and a slim or\n  distroless runtime base where practical.\n- **Remote downloads without verification.** `curl | sh` or downloading binaries without\n  checksum verification.\n\n### Image size (major / minor)\n\n- Use multi-stage builds: compile or install dependencies in a builder stage, copy only\n  artifacts into the runtime stage.\n- Combine package installation and cache cleanup in the same `RUN` layer\n  (for example `apt-get install --no-install-recommends ... && rm -rf /var/lib/apt/lists/*`).\n- Disable package manager caches (`pip install --no-cache-dir`, `npm ci` followed by\n  removing dev dependencies or using a production install).\n- Ensure `.dockerignore` excludes `.git`, `node_modules`, virtual environments, build\n  output, test data, and local environment files.\n\n### Build cache efficiency (minor)\n\n- Copy dependency manifests (`package.json` and lockfile, `requirements.txt`,\n  `pyproject.toml` and lockfile, `go.mod`/`go.sum`) and install dependencies **before**\n  copying the rest of the source, so code changes do not invalidate the dependency layer.\n- Order instructions from least to most frequently changing.\n- Avoid `COPY . .` early in the file.\n\n### Reproducibility (minor)\n\n- Use lockfiles and deterministic install commands (`npm ci`, `pip install -r` with\n  pinned versions, `go mod download`).\n- Pin versions of OS packages that matter for behavior.\n- Avoid `latest` tags anywhere.\n\n### Runtime correctness (major / minor)\n\n- Use exec form for `CMD`/`ENTRYPOINT` (`[\"node\", \"server.js\"]`) so the process receives\n  signals and shuts down gracefully. Shell form wraps the process in a shell that does not\n  forward signals.\n- Ensure only one main process, or use a minimal init (`--init` or `tini`) if the app spawns\n  children.\n- Declare `EXPOSE` for documentation and add a `HEALTHCHECK` when the orchestrator does not\n  provide its own health probes.\n- Set `WORKDIR` explicitly instead of `cd` in `RUN` instructions.\n- Language-specific settings: for Python, `PYTHONDONTWRITEBYTECODE=1` and\n  `PYTHONUNBUFFERED=1`; for Node.js, `NODE_ENV=production`.\n\n## Output format\n\n```\n## Summary\n<image purpose, overall risk level, biggest win>\n\n## Findings\n| # | Severity | Line | Issue | Fix |\n|---|----------|------|-------|-----|\n\n## Suggested Dockerfile\n<full corrected Dockerfile, only if there are 3+ findings or any blocker>\n\n## Expected impact\n<size, build time, and security improvements, stated as estimates>\n```\n\nDo not claim exact size reductions without building the image; label estimates as\nestimates.\n",
        "files": [
          {
            "path": "SKILL.md",
            "size": 4177,
            "sha256": "b39876c570d0ad211caa3f7608eff18a698ab3fdf4969a0470b28cf2590068f9"
          }
        ],
        "compatibility": {
          "instruction_only": true,
          "client_specific_free": true,
          "portable": true,
          "notes": [],
          "clients": {
            "claude": {
              "label": "Claude Code",
              "status": "verified_static"
            },
            "codex": {
              "label": "Codex",
              "status": "verified_static"
            }
          },
          "checks_performed": [
            "SKILL.md validates against the Agent Skills specification",
            "No scripts or executable files (instruction-only)",
            "No client-specific names, files, placeholders or config paths in instructions",
            "No experimental frontmatter fields with client-dependent support"
          ]
        },
        "owner": "Alice Cohen (Employee)",
        "versions": [
          {
            "version": "1.0.0",
            "content_hash": "sha256:78e90d6fc0c3b73cfe2f7b988d6e2a7a8e87779c67c2c4ff4e79ca5c8f238993",
            "commit_sha": "f02e5fcf77c9cff1c089c8324602a9789301fcbb",
            "published_at": "2026-11-01T17:14:25.598951Z",
            "file_count": 1,
            "size_bytes": 4177,
            "changelog": "Initial version"
          }
        ],
        "approval_history": [
          {
            "submission_id": 4,
            "version": "1.0.0",
            "decision": "approved",
            "reviewer": "Bob Mizrahi (Team Lead)",
            "submitted_by": "Alice Cohen (Employee)",
            "comment": "Seeded demo skill: reviewed and approved.",
            "content_hash": "sha256:78e90d6fc0c3b73cfe2f7b988d6e2a7a8e87779c67c2c4ff4e79ca5c8f238993",
            "commit_sha": "f02e5fcf77c9cff1c089c8324602a9789301fcbb",
            "created_at": "2026-11-01T07:48:51.323466Z"
          }
        ]
      }
    ],
    "fastapi-best-practices": [
      {
        "name": "fastapi-best-practices",
        "description": "Guides the design, implementation, and review of Python FastAPI services, including project layout, Pydantic models, dependency injection, async I/O, error handling, database sessions, security, and testing. Use when building a new FastAPI endpoint or service, refactoring an existing one, or reviewing FastAPI code.",
        "scope": "project",
        "project": "Applied",
        "category": "Backend",
        "framework": "FastAPI",
        "technology": "Python",
        "use_case": "Development",
        "tags": [
          "api",
          "async",
          "fastapi",
          "pydantic",
          "python"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "version": "1.0.0",
        "status": "approved",
        "content_hash": "sha256:222a0b091c0085f86e6e076fed2467d80a8c34f85d38d1b803e1a6261011c3c1",
        "commit_sha": "c4fcdfbec57ef5a27ee794c910d9d8846cf09761",
        "published_at": "2026-10-31T07:02:25.583705Z",
        "portable": true,
        "client_status": {
          "claude": "verified_static",
          "codex": "verified_static"
        },
        "selected_version": "1.0.0",
        "skill_md": "---\nname: fastapi-best-practices\ndescription: Guides the design, implementation, and review of Python FastAPI services, including project layout, Pydantic models, dependency injection, async I/O, error handling, database sessions, security, and testing. Use when building a new FastAPI endpoint or service, refactoring an existing one, or reviewing FastAPI code.\nlicense: MIT\n---\n\n# FastAPI Best Practices\n\nWrite FastAPI code that is typed, testable, and safe by default. When reviewing existing\ncode, follow the same rules and point to the exact location of each deviation.\n\n## Project layout\n\nPrefer a layout organized by responsibility:\n\n```\napp/\n  main.py          # create_app(), router registration, middleware\n  config.py        # settings loaded from environment (pydantic-settings or similar)\n  db.py            # engine and session factory\n  models.py        # ORM models\n  schemas.py       # Pydantic request/response models\n  api/             # routers, one module per resource\n  services/        # business logic, no FastAPI imports\ntests/\n```\n\nKeep business logic in plain functions or classes in `services/` so it can be tested\nwithout HTTP. Routers translate HTTP to service calls and back.\n\n## Request and response models\n\n- Define explicit Pydantic models for every request body and response. Do not return ORM\n  objects or raw dicts from public endpoints.\n- Use separate models for input and output (`UserCreate`, `UserRead`) so internal fields\n  such as password hashes can never leak.\n- Declare `response_model` (or a return type annotation) on every route so the OpenAPI\n  schema is accurate and output is filtered.\n- Validate constraints in the schema (`Field(min_length=1, max_length=200)`, `EmailStr`,\n  enums) instead of in handler code.\n\n## Dependency injection\n\n- Provide database sessions, the current user, and settings through `Depends`.\n- Use a generator dependency (`yield`) for resources that must be closed, such as a\n  database session, so cleanup runs even when the handler raises.\n- Keep dependencies small and composable. Authorization checks (for example\n  `require_role(\"admin\")`) belong in dependencies, not copied into each handler.\n- Override dependencies in tests with `app.dependency_overrides`.\n\n## Async correctness\n\n- Use `async def` only when every I/O call inside is awaited with an async library.\n- Never call blocking I/O (synchronous database drivers, `requests`, `time.sleep`, large\n  file reads) inside `async def`. It blocks the event loop for all requests. Either use a\n  plain `def` endpoint (FastAPI runs it in a thread pool) or move the call to\n  `run_in_threadpool`.\n- Share HTTP clients (`httpx.AsyncClient`) across requests via application lifespan,\n  rather than creating one per request.\n\n## Errors\n\n- Raise `HTTPException` with an accurate status code and a stable, non-sensitive\n  `detail` message. Do not leak stack traces, SQL, or file paths to clients.\n- Map domain exceptions to HTTP responses in one place with exception handlers.\n- Use 400/422 for invalid input, 401 for missing authentication, 403 for insufficient\n  permission, 404 for missing resources, 409 for conflicts (duplicates, version\n  mismatch).\n\n## Database\n\n- One session per request, committed or rolled back in a single place.\n- Avoid N+1 queries: load related objects explicitly when listing.\n- Use migrations (for example Alembic) for schema changes; never rely on automatic table\n  creation in production.\n- Enforce uniqueness and foreign keys in the database, not only in Python.\n\n## Security\n\n- Load secrets from the environment; never commit them.\n- Configure CORS with an explicit list of allowed origins. Do not combine\n  `allow_origins=[\"*\"]` with credentials.\n- Enforce authorization on the server for every state-changing operation. Never trust a\n  role or user id sent by the client without verification.\n- Limit request body and upload sizes; validate uploaded file types and names.\n- Hash passwords with a slow password hashing algorithm (argon2 or bcrypt).\n\n## Testing\n\n- Use `TestClient` (or `httpx.AsyncClient` with an ASGI transport) against an app built by\n  a `create_app()` factory.\n- Use an isolated database per test session (temporary SQLite file or a disposable\n  database) and override the session dependency.\n- Test the unhappy paths: validation errors, forbidden access, not-found, conflicts.\n\n## Review output\n\nWhen reviewing, report findings as:\n\n```\n[Severity] <title>\nLocation: <file>:<line>\nIssue: <what is wrong and its effect>\nFix: <concrete change>\n```\n\nSeverities: Blocker (security or data integrity), Major (likely bug or blocking I/O in\nasync code), Minor (structure or typing), Nit (style).\n",
        "body": "\n# FastAPI Best Practices\n\nWrite FastAPI code that is typed, testable, and safe by default. When reviewing existing\ncode, follow the same rules and point to the exact location of each deviation.\n\n## Project layout\n\nPrefer a layout organized by responsibility:\n\n```\napp/\n  main.py          # create_app(), router registration, middleware\n  config.py        # settings loaded from environment (pydantic-settings or similar)\n  db.py            # engine and session factory\n  models.py        # ORM models\n  schemas.py       # Pydantic request/response models\n  api/             # routers, one module per resource\n  services/        # business logic, no FastAPI imports\ntests/\n```\n\nKeep business logic in plain functions or classes in `services/` so it can be tested\nwithout HTTP. Routers translate HTTP to service calls and back.\n\n## Request and response models\n\n- Define explicit Pydantic models for every request body and response. Do not return ORM\n  objects or raw dicts from public endpoints.\n- Use separate models for input and output (`UserCreate`, `UserRead`) so internal fields\n  such as password hashes can never leak.\n- Declare `response_model` (or a return type annotation) on every route so the OpenAPI\n  schema is accurate and output is filtered.\n- Validate constraints in the schema (`Field(min_length=1, max_length=200)`, `EmailStr`,\n  enums) instead of in handler code.\n\n## Dependency injection\n\n- Provide database sessions, the current user, and settings through `Depends`.\n- Use a generator dependency (`yield`) for resources that must be closed, such as a\n  database session, so cleanup runs even when the handler raises.\n- Keep dependencies small and composable. Authorization checks (for example\n  `require_role(\"admin\")`) belong in dependencies, not copied into each handler.\n- Override dependencies in tests with `app.dependency_overrides`.\n\n## Async correctness\n\n- Use `async def` only when every I/O call inside is awaited with an async library.\n- Never call blocking I/O (synchronous database drivers, `requests`, `time.sleep`, large\n  file reads) inside `async def`. It blocks the event loop for all requests. Either use a\n  plain `def` endpoint (FastAPI runs it in a thread pool) or move the call to\n  `run_in_threadpool`.\n- Share HTTP clients (`httpx.AsyncClient`) across requests via application lifespan,\n  rather than creating one per request.\n\n## Errors\n\n- Raise `HTTPException` with an accurate status code and a stable, non-sensitive\n  `detail` message. Do not leak stack traces, SQL, or file paths to clients.\n- Map domain exceptions to HTTP responses in one place with exception handlers.\n- Use 400/422 for invalid input, 401 for missing authentication, 403 for insufficient\n  permission, 404 for missing resources, 409 for conflicts (duplicates, version\n  mismatch).\n\n## Database\n\n- One session per request, committed or rolled back in a single place.\n- Avoid N+1 queries: load related objects explicitly when listing.\n- Use migrations (for example Alembic) for schema changes; never rely on automatic table\n  creation in production.\n- Enforce uniqueness and foreign keys in the database, not only in Python.\n\n## Security\n\n- Load secrets from the environment; never commit them.\n- Configure CORS with an explicit list of allowed origins. Do not combine\n  `allow_origins=[\"*\"]` with credentials.\n- Enforce authorization on the server for every state-changing operation. Never trust a\n  role or user id sent by the client without verification.\n- Limit request body and upload sizes; validate uploaded file types and names.\n- Hash passwords with a slow password hashing algorithm (argon2 or bcrypt).\n\n## Testing\n\n- Use `TestClient` (or `httpx.AsyncClient` with an ASGI transport) against an app built by\n  a `create_app()` factory.\n- Use an isolated database per test session (temporary SQLite file or a disposable\n  database) and override the session dependency.\n- Test the unhappy paths: validation errors, forbidden access, not-found, conflicts.\n\n## Review output\n\nWhen reviewing, report findings as:\n\n```\n[Severity] <title>\nLocation: <file>:<line>\nIssue: <what is wrong and its effect>\nFix: <concrete change>\n```\n\nSeverities: Blocker (security or data integrity), Major (likely bug or blocking I/O in\nasync code), Minor (structure or typing), Nit (style).\n",
        "files": [
          {
            "path": "SKILL.md",
            "size": 4673,
            "sha256": "452f9291b45a720ddb8cab652cc0ed5ca8b780e549471ef1ee842ce15a8548d7"
          }
        ],
        "compatibility": {
          "instruction_only": true,
          "client_specific_free": true,
          "portable": true,
          "notes": [],
          "clients": {
            "claude": {
              "label": "Claude Code",
              "status": "verified_static"
            },
            "codex": {
              "label": "Codex",
              "status": "verified_static"
            }
          },
          "checks_performed": [
            "SKILL.md validates against the Agent Skills specification",
            "No scripts or executable files (instruction-only)",
            "No client-specific names, files, placeholders or config paths in instructions",
            "No experimental frontmatter fields with client-dependent support"
          ]
        },
        "owner": "Alice Cohen (Employee)",
        "versions": [
          {
            "version": "1.0.0",
            "content_hash": "sha256:222a0b091c0085f86e6e076fed2467d80a8c34f85d38d1b803e1a6261011c3c1",
            "commit_sha": "c4fcdfbec57ef5a27ee794c910d9d8846cf09761",
            "published_at": "2026-10-31T07:02:25.583705Z",
            "file_count": 1,
            "size_bytes": 4673,
            "changelog": "Initial version"
          }
        ],
        "approval_history": [
          {
            "submission_id": 3,
            "version": "1.0.0",
            "decision": "approved",
            "reviewer": "Bob Mizrahi (Team Lead)",
            "submitted_by": "Alice Cohen (Employee)",
            "comment": "Seeded demo skill: reviewed and approved.",
            "content_hash": "sha256:222a0b091c0085f86e6e076fed2467d80a8c34f85d38d1b803e1a6261011c3c1",
            "commit_sha": "c4fcdfbec57ef5a27ee794c910d9d8846cf09761",
            "created_at": "2026-10-30T12:42:51.605136Z"
          }
        ]
      }
    ],
    "git-commit-message": [
      {
        "name": "git-commit-message",
        "description": "Writes clear, conventional Git commit messages from staged changes or a description of the work, following the Conventional Commits format with a concise subject and an explanatory body. Use when the user asks for a commit message, wants to split work into logical commits, or asks to improve an existing commit message.",
        "scope": "global",
        "project": null,
        "category": "General",
        "framework": "Git",
        "technology": "Git",
        "use_case": "Productivity",
        "tags": [
          "conventional-commits",
          "git",
          "workflow"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "version": "1.0.0",
        "status": "approved",
        "content_hash": "sha256:aaf32fb73d8159afa6e580106a4828a6e716626569fbb8da49b66c8c18c2a638",
        "commit_sha": "5c45f497588855abd0f33d0df3ccbc2868cab60f",
        "published_at": "2026-11-04T17:50:25.519167Z",
        "portable": true,
        "client_status": {
          "claude": "verified_static",
          "codex": "verified_static"
        },
        "selected_version": "1.0.0",
        "skill_md": "---\nname: git-commit-message\ndescription: Writes clear, conventional Git commit messages from staged changes or a description of the work, following the Conventional Commits format with a concise subject and an explanatory body. Use when the user asks for a commit message, wants to split work into logical commits, or asks to improve an existing commit message.\nlicense: MIT\n---\n\n# Git Commit Message\n\nWrite commit messages that let a future reader understand **what** changed and **why**\nwithout opening the diff.\n\n## Gather context\n\n1. Look at the staged diff (`git diff --staged`). If nothing is staged, look at the\n   unstaged diff and tell the user that nothing is staged yet.\n2. Check recent history (`git log --oneline -15`) to match the repository's existing\n   conventions: whether it uses Conventional Commits, scopes, ticket prefixes, or\n   sentence case. **Existing repository conventions take precedence over this guide.**\n3. If the diff mixes unrelated changes (for example a refactor plus a bug fix), recommend\n   splitting it into separate commits and propose the groupings by file or hunk.\n\n## Format\n\n```\n<type>(<optional scope>): <subject>\n\n<body>\n\n<footer>\n```\n\n### Type\n\n| Type | Use for |\n|---|---|\n| `feat` | A new user-facing capability |\n| `fix` | A bug fix |\n| `refactor` | Code change that neither fixes a bug nor adds a feature |\n| `perf` | Performance improvement |\n| `test` | Adding or correcting tests only |\n| `docs` | Documentation only |\n| `build` | Build system, dependencies |\n| `ci` | CI configuration |\n| `chore` | Maintenance that does not fit elsewhere |\n| `style` | Formatting only, no code meaning change |\n\n### Subject line\n\n- Imperative mood: \"add\", \"fix\", \"remove\" — not \"added\" or \"adds\". Test: the subject\n  should complete the sentence \"If applied, this commit will ...\".\n- At most 72 characters including the type and scope; aim for 50.\n- No trailing period.\n- Describe the change, not the activity (\"fix race in token refresh\", not \"fix bug\" or\n  \"changes\").\n\n### Body\n\n- Separate from the subject with a blank line. Wrap at 72 characters.\n- Explain **why** the change was needed and what the previous behavior was. The diff\n  already shows how.\n- Mention notable side effects, trade-offs, or follow-up work.\n- Omit the body for trivial changes where the subject says everything.\n\n### Footer\n\n- Reference issues using the repository's convention (for example `Refs: #123` or\n  `Closes: PROJ-42`).\n- For breaking changes, add `!` after the type or scope and a `BREAKING CHANGE:` footer\n  describing what consumers must change.\n\n## Examples\n\n```\nfix(auth): refresh access token before expiry instead of after 401\n\nRequests made in the 30 seconds before expiry could fail with 401\nand were not retried, logging users out of long-running sessions.\nRefresh the token proactively when less than 60 seconds remain.\n\nCloses: #482\n```\n\n```\nrefactor(api): extract pagination into a shared dependency\n```\n\n```\nfeat(export)!: return CSV exports as streamed responses\n\nBREAKING CHANGE: /export now returns text/csv instead of a JSON\nenvelope. Clients must read the response body as a stream.\n```\n\n## Output\n\nProvide the commit message in a fenced code block, ready to paste. If you recommended\nsplitting the change, provide one message per proposed commit with the files each one\nshould include. Do not run `git commit` unless the user explicitly asks you to.\n",
        "body": "\n# Git Commit Message\n\nWrite commit messages that let a future reader understand **what** changed and **why**\nwithout opening the diff.\n\n## Gather context\n\n1. Look at the staged diff (`git diff --staged`). If nothing is staged, look at the\n   unstaged diff and tell the user that nothing is staged yet.\n2. Check recent history (`git log --oneline -15`) to match the repository's existing\n   conventions: whether it uses Conventional Commits, scopes, ticket prefixes, or\n   sentence case. **Existing repository conventions take precedence over this guide.**\n3. If the diff mixes unrelated changes (for example a refactor plus a bug fix), recommend\n   splitting it into separate commits and propose the groupings by file or hunk.\n\n## Format\n\n```\n<type>(<optional scope>): <subject>\n\n<body>\n\n<footer>\n```\n\n### Type\n\n| Type | Use for |\n|---|---|\n| `feat` | A new user-facing capability |\n| `fix` | A bug fix |\n| `refactor` | Code change that neither fixes a bug nor adds a feature |\n| `perf` | Performance improvement |\n| `test` | Adding or correcting tests only |\n| `docs` | Documentation only |\n| `build` | Build system, dependencies |\n| `ci` | CI configuration |\n| `chore` | Maintenance that does not fit elsewhere |\n| `style` | Formatting only, no code meaning change |\n\n### Subject line\n\n- Imperative mood: \"add\", \"fix\", \"remove\" — not \"added\" or \"adds\". Test: the subject\n  should complete the sentence \"If applied, this commit will ...\".\n- At most 72 characters including the type and scope; aim for 50.\n- No trailing period.\n- Describe the change, not the activity (\"fix race in token refresh\", not \"fix bug\" or\n  \"changes\").\n\n### Body\n\n- Separate from the subject with a blank line. Wrap at 72 characters.\n- Explain **why** the change was needed and what the previous behavior was. The diff\n  already shows how.\n- Mention notable side effects, trade-offs, or follow-up work.\n- Omit the body for trivial changes where the subject says everything.\n\n### Footer\n\n- Reference issues using the repository's convention (for example `Refs: #123` or\n  `Closes: PROJ-42`).\n- For breaking changes, add `!` after the type or scope and a `BREAKING CHANGE:` footer\n  describing what consumers must change.\n\n## Examples\n\n```\nfix(auth): refresh access token before expiry instead of after 401\n\nRequests made in the 30 seconds before expiry could fail with 401\nand were not retried, logging users out of long-running sessions.\nRefresh the token proactively when less than 60 seconds remain.\n\nCloses: #482\n```\n\n```\nrefactor(api): extract pagination into a shared dependency\n```\n\n```\nfeat(export)!: return CSV exports as streamed responses\n\nBREAKING CHANGE: /export now returns text/csv instead of a JSON\nenvelope. Clients must read the response body as a stream.\n```\n\n## Output\n\nProvide the commit message in a fenced code block, ready to paste. If you recommended\nsplitting the change, provide one message per proposed commit with the files each one\nshould include. Do not run `git commit` unless the user explicitly asks you to.\n",
        "files": [
          {
            "path": "SKILL.md",
            "size": 3400,
            "sha256": "cfb93bb03dfc11a7ab2be286ad222938372b12f5f2c25c4b29e19cd15cc8270a"
          }
        ],
        "compatibility": {
          "instruction_only": true,
          "client_specific_free": true,
          "portable": true,
          "notes": [],
          "clients": {
            "claude": {
              "label": "Claude Code",
              "status": "verified_static"
            },
            "codex": {
              "label": "Codex",
              "status": "verified_static"
            }
          },
          "checks_performed": [
            "SKILL.md validates against the Agent Skills specification",
            "No scripts or executable files (instruction-only)",
            "No client-specific names, files, placeholders or config paths in instructions",
            "No experimental frontmatter fields with client-dependent support"
          ]
        },
        "owner": "Alice Cohen (Employee)",
        "versions": [
          {
            "version": "1.0.0",
            "content_hash": "sha256:aaf32fb73d8159afa6e580106a4828a6e716626569fbb8da49b66c8c18c2a638",
            "commit_sha": "5c45f497588855abd0f33d0df3ccbc2868cab60f",
            "published_at": "2026-11-04T17:50:25.519167Z",
            "file_count": 1,
            "size_bytes": 3400,
            "changelog": "Initial version"
          }
        ],
        "approval_history": [
          {
            "submission_id": 6,
            "version": "1.0.0",
            "decision": "approved",
            "reviewer": "Bob Mizrahi (Team Lead)",
            "submitted_by": "Alice Cohen (Employee)",
            "comment": "Seeded demo skill: reviewed and approved.",
            "content_hash": "sha256:aaf32fb73d8159afa6e580106a4828a6e716626569fbb8da49b66c8c18c2a638",
            "commit_sha": "5c45f497588855abd0f33d0df3ccbc2868cab60f",
            "created_at": "2026-11-04T07:58:51.732948Z"
          }
        ]
      }
    ],
    "nextjs-performance": [
      {
        "name": "nextjs-performance",
        "description": "Diagnoses and fixes performance problems in Next.js App Router applications, covering bundle size, server vs client components, data fetching, caching, images, fonts, and Core Web Vitals. Use when a Next.js page is slow, a Lighthouse or Web Vitals score regressed, or the user asks how to optimize a Next.js app.",
        "scope": "project",
        "project": "El Al",
        "category": "Frontend",
        "framework": "Next.js",
        "technology": "TypeScript",
        "use_case": "Optimization",
        "tags": [
          "bundle-size",
          "caching",
          "nextjs",
          "web-vitals"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "version": "1.0.0",
        "status": "approved",
        "content_hash": "sha256:d50665c9c4f32367ca124f80afc24bc89af4b4c3c8af9b40401af5c2de0dd3ff",
        "commit_sha": "2abfd65b7c9d2950bf31b9fa22bf605fb118143e",
        "published_at": "2026-10-29T17:44:25.061981Z",
        "portable": true,
        "client_status": {
          "claude": "verified_static",
          "codex": "verified_static"
        },
        "selected_version": "1.0.0",
        "skill_md": "---\nname: nextjs-performance\ndescription: Diagnoses and fixes performance problems in Next.js App Router applications, covering bundle size, server vs client components, data fetching, caching, images, fonts, and Core Web Vitals. Use when a Next.js page is slow, a Lighthouse or Web Vitals score regressed, or the user asks how to optimize a Next.js app.\nlicense: MIT\n---\n\n# Next.js Performance\n\nImprove real, measurable performance of a Next.js application. Optimize based on\nevidence, change one thing at a time, and confirm each improvement with a measurement.\n\n## Step 1: Establish a baseline\n\nBefore changing code, collect at least one of the following and record the numbers:\n\n- A production build output (`next build`). Note the route table: first-load JS per\n  route and which routes are static, dynamic, or partially prerendered.\n- Lighthouse or PageSpeed results for the slow page (LCP, INP, CLS, TTFB).\n- Field data if available (Web Vitals reported by the app or analytics).\n\nAlways measure a production build, never the development server, which is\nintentionally unoptimized.\n\nIdentify the main bottleneck category before acting:\n\n| Symptom | Likely category |\n|---|---|\n| High TTFB | Server rendering, slow data fetching, missing caching |\n| High LCP with low TTFB | Large hero image, render-blocking fonts or CSS, client-only rendering |\n| High INP | Heavy client JavaScript, long tasks, expensive re-renders |\n| High CLS | Images or embeds without dimensions, late-loading fonts, injected banners |\n| Large first-load JS | Too many client components, heavy libraries in the client bundle |\n\n## Step 2: Apply targeted fixes\n\n### Server and client components\n\n- Keep components as Server Components by default. Add `\"use client\"` only to the\n  smallest interactive leaf that needs state, effects, or browser APIs.\n- Do not mark a layout or page as a client component just to use one hook. Extract the\n  interactive part into its own component.\n- Pass serializable data from server to client components; do not import server-only\n  modules (database clients, secrets) into client components. Use the `server-only`\n  package to enforce this.\n\n### Bundle size\n\n- Find heavy dependencies with a bundle analyzer. Replace or lazy-load libraries that are\n  large relative to their use (date libraries, charting, rich text editors, icon packs\n  imported wholesale).\n- Use `next/dynamic` for components that are below the fold, behind interaction, or\n  browser-only (`ssr: false` only when truly necessary).\n- Import only what you use (`import { debounce } from \"lodash-es\"`, not the whole\n  package).\n\n### Data fetching and caching\n\n- Fetch data on the server, close to where it is used. Run independent requests in\n  parallel with `Promise.all` instead of sequential `await`s (request waterfalls).\n- Decide the caching behavior of each route deliberately: static, time-based\n  revalidation, or dynamic. Check the current Next.js version's caching defaults in the\n  official documentation before relying on them, because defaults have changed between\n  major versions.\n- Use streaming with `loading.tsx` or `<Suspense>` boundaries so slow data does not block\n  the entire page.\n- Deduplicate repeated data access in a single request (for example, with React `cache`).\n\n### Images\n\n- Use `next/image` with explicit `width`/`height` or `fill` plus a sized container, so the\n  browser reserves space (prevents CLS).\n- Mark the LCP image with `priority` (or the equivalent preload option in the installed\n  version). Do not mark more than one or two images as priority.\n- Provide accurate `sizes` for responsive images so the browser does not download\n  oversized files.\n\n### Fonts and CSS\n\n- Use `next/font` to self-host fonts and avoid layout shift. Limit the number of weights\n  and subsets.\n- Avoid large global CSS imports for styles used on a single route.\n\n### Third-party scripts\n\n- Load analytics, chat widgets, and tag managers with `next/script` using\n  `afterInteractive` or `lazyOnload`. Remove scripts that are no longer used.\n\n### Rendering cost on the client\n\n- Look for long tasks over 50 ms in a performance profile. Break up heavy work, memoize\n  expensive derived data, and virtualize long lists.\n\n## Step 3: Verify\n\nRebuild and re-measure using the same method as the baseline. Report:\n\n```\n## Baseline\n<metric values and how they were measured>\n\n## Changes\n1. <change> — <why it addresses the bottleneck>\n\n## Result\n<new metric values, with the difference>\n\n## Remaining opportunities\n<ranked list, highest expected impact first>\n```\n\nIf a change does not improve the metric it targeted, revert it rather than keeping\nspeculative complexity.\n",
        "body": "\n# Next.js Performance\n\nImprove real, measurable performance of a Next.js application. Optimize based on\nevidence, change one thing at a time, and confirm each improvement with a measurement.\n\n## Step 1: Establish a baseline\n\nBefore changing code, collect at least one of the following and record the numbers:\n\n- A production build output (`next build`). Note the route table: first-load JS per\n  route and which routes are static, dynamic, or partially prerendered.\n- Lighthouse or PageSpeed results for the slow page (LCP, INP, CLS, TTFB).\n- Field data if available (Web Vitals reported by the app or analytics).\n\nAlways measure a production build, never the development server, which is\nintentionally unoptimized.\n\nIdentify the main bottleneck category before acting:\n\n| Symptom | Likely category |\n|---|---|\n| High TTFB | Server rendering, slow data fetching, missing caching |\n| High LCP with low TTFB | Large hero image, render-blocking fonts or CSS, client-only rendering |\n| High INP | Heavy client JavaScript, long tasks, expensive re-renders |\n| High CLS | Images or embeds without dimensions, late-loading fonts, injected banners |\n| Large first-load JS | Too many client components, heavy libraries in the client bundle |\n\n## Step 2: Apply targeted fixes\n\n### Server and client components\n\n- Keep components as Server Components by default. Add `\"use client\"` only to the\n  smallest interactive leaf that needs state, effects, or browser APIs.\n- Do not mark a layout or page as a client component just to use one hook. Extract the\n  interactive part into its own component.\n- Pass serializable data from server to client components; do not import server-only\n  modules (database clients, secrets) into client components. Use the `server-only`\n  package to enforce this.\n\n### Bundle size\n\n- Find heavy dependencies with a bundle analyzer. Replace or lazy-load libraries that are\n  large relative to their use (date libraries, charting, rich text editors, icon packs\n  imported wholesale).\n- Use `next/dynamic` for components that are below the fold, behind interaction, or\n  browser-only (`ssr: false` only when truly necessary).\n- Import only what you use (`import { debounce } from \"lodash-es\"`, not the whole\n  package).\n\n### Data fetching and caching\n\n- Fetch data on the server, close to where it is used. Run independent requests in\n  parallel with `Promise.all` instead of sequential `await`s (request waterfalls).\n- Decide the caching behavior of each route deliberately: static, time-based\n  revalidation, or dynamic. Check the current Next.js version's caching defaults in the\n  official documentation before relying on them, because defaults have changed between\n  major versions.\n- Use streaming with `loading.tsx` or `<Suspense>` boundaries so slow data does not block\n  the entire page.\n- Deduplicate repeated data access in a single request (for example, with React `cache`).\n\n### Images\n\n- Use `next/image` with explicit `width`/`height` or `fill` plus a sized container, so the\n  browser reserves space (prevents CLS).\n- Mark the LCP image with `priority` (or the equivalent preload option in the installed\n  version). Do not mark more than one or two images as priority.\n- Provide accurate `sizes` for responsive images so the browser does not download\n  oversized files.\n\n### Fonts and CSS\n\n- Use `next/font` to self-host fonts and avoid layout shift. Limit the number of weights\n  and subsets.\n- Avoid large global CSS imports for styles used on a single route.\n\n### Third-party scripts\n\n- Load analytics, chat widgets, and tag managers with `next/script` using\n  `afterInteractive` or `lazyOnload`. Remove scripts that are no longer used.\n\n### Rendering cost on the client\n\n- Look for long tasks over 50 ms in a performance profile. Break up heavy work, memoize\n  expensive derived data, and virtualize long lists.\n\n## Step 3: Verify\n\nRebuild and re-measure using the same method as the baseline. Report:\n\n```\n## Baseline\n<metric values and how they were measured>\n\n## Changes\n1. <change> — <why it addresses the bottleneck>\n\n## Result\n<new metric values, with the difference>\n\n## Remaining opportunities\n<ranked list, highest expected impact first>\n```\n\nIf a change does not improve the metric it targeted, revert it rather than keeping\nspeculative complexity.\n",
        "files": [
          {
            "path": "SKILL.md",
            "size": 4668,
            "sha256": "3c44b0576846993a25cca47326af3abcd15ad45b10d442c01be8466f73caf277"
          }
        ],
        "compatibility": {
          "instruction_only": true,
          "client_specific_free": true,
          "portable": true,
          "notes": [],
          "clients": {
            "claude": {
              "label": "Claude Code",
              "status": "verified_static"
            },
            "codex": {
              "label": "Codex",
              "status": "verified_static"
            }
          },
          "checks_performed": [
            "SKILL.md validates against the Agent Skills specification",
            "No scripts or executable files (instruction-only)",
            "No client-specific names, files, placeholders or config paths in instructions",
            "No experimental frontmatter fields with client-dependent support"
          ]
        },
        "owner": "Alice Cohen (Employee)",
        "versions": [
          {
            "version": "1.0.0",
            "content_hash": "sha256:d50665c9c4f32367ca124f80afc24bc89af4b4c3c8af9b40401af5c2de0dd3ff",
            "commit_sha": "2abfd65b7c9d2950bf31b9fa22bf605fb118143e",
            "published_at": "2026-10-29T17:44:25.061981Z",
            "file_count": 1,
            "size_bytes": 4668,
            "changelog": "Initial version"
          }
        ],
        "approval_history": [
          {
            "submission_id": 2,
            "version": "1.0.0",
            "decision": "approved",
            "reviewer": "Bob Mizrahi (Team Lead)",
            "submitted_by": "Alice Cohen (Employee)",
            "comment": "Seeded demo skill: reviewed and approved.",
            "content_hash": "sha256:d50665c9c4f32367ca124f80afc24bc89af4b4c3c8af9b40401af5c2de0dd3ff",
            "commit_sha": "2abfd65b7c9d2950bf31b9fa22bf605fb118143e",
            "created_at": "2026-10-29T07:23:51.438485Z"
          }
        ]
      }
    ],
    "react-code-review": [
      {
        "name": "react-code-review",
        "description": "Reviews React components and hooks for correctness, rendering performance, accessibility, and maintainability. Use when the user asks for a review of React or TSX/JSX code, a pull request touching React components, or help diagnosing re-render, state, or effect bugs.",
        "scope": "project",
        "project": "El Al",
        "category": "Frontend",
        "framework": "React",
        "technology": "TypeScript",
        "use_case": "Code Review",
        "tags": [
          "accessibility",
          "hooks",
          "performance",
          "react",
          "review"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "version": "1.0.0",
        "status": "approved",
        "content_hash": "sha256:1a1acf393bf67ed4f6aa6f201b045157f6ddd71cfd5aa5bc9994508b424778c8",
        "commit_sha": "cf8089cf14c132b27793130e8a41f7db5336a0df",
        "published_at": "2026-10-28T07:34:25.611097Z",
        "portable": true,
        "client_status": {
          "claude": "verified_static",
          "codex": "verified_static"
        },
        "selected_version": "1.0.0",
        "skill_md": "---\nname: react-code-review\ndescription: Reviews React components and hooks for correctness, rendering performance, accessibility, and maintainability. Use when the user asks for a review of React or TSX/JSX code, a pull request touching React components, or help diagnosing re-render, state, or effect bugs.\nlicense: MIT\n---\n\n# React Code Review\n\nPerform a focused, evidence-based review of React code. Every finding must point at a\nspecific file and line (or code excerpt), explain the concrete consequence, and propose\nthe smallest correct fix.\n\n## Scope\n\nReview only the code you were given or the files changed in the pull request. Read\nsurrounding files (parent components, custom hooks, shared types) when you need them to\nconfirm a finding, but do not report issues in code outside the change unless the change\nmakes them worse.\n\n## Review procedure\n\n1. **Understand intent first.** Summarize in one or two sentences what the change is meant\n   to do. If you cannot tell, say so and ask before reviewing deeply.\n2. **Walk the checklist below** in order of severity. Stop listing minor items once you\n   have more than ten findings; report the most important ones.\n3. **Verify each finding.** Before reporting, re-read the code path and confirm the\n   problem is real (for example, that a dependency really changes on every render).\n   Drop anything you cannot substantiate.\n4. **Write the report** using the output format at the end of this file.\n\n## Checklist\n\n### Correctness (blocker / major)\n\n- **Hooks rules:** hooks called conditionally, inside loops, or after an early return.\n- **Effect dependencies:** missing dependencies that cause stale closures; objects,\n  arrays, or inline functions in dependency arrays that change every render and cause\n  effect loops.\n- **Effect cleanup:** subscriptions, timers, event listeners, `AbortController`s, and\n  WebSocket connections that are never cleaned up.\n- **Race conditions:** async effects that can set state after a newer request finished or\n  after unmount. Recommend an `ignore` flag or `AbortController`.\n- **State derivation:** state that duplicates props or other state and can drift. Prefer\n  computing the value during render.\n- **State updates:** updates based on previous state that do not use the functional form\n  (`setCount(c => c + 1)`), and direct mutation of state objects or arrays.\n- **Keys:** list items using array index as key when items can be reordered, inserted,\n  or removed; missing keys; non-unique keys.\n- **Controlled inputs:** inputs switching between controlled and uncontrolled\n  (`value` becoming `undefined`).\n\n### Performance (major / minor)\n\n- Expensive computation during render without memoization, when inputs rarely change.\n- Context providers whose `value` is a new object on every render, causing all consumers\n  to re-render.\n- `React.memo`, `useMemo`, or `useCallback` used where props change every render anyway\n  (the memoization has cost but no benefit). Recommend removing it.\n- Large lists rendered without virtualization (more than a few hundred rows).\n- Components defined inside other components (remounts on every parent render).\n\n### Accessibility (major)\n\n- Clickable `div`/`span` elements without a role, keyboard handler, and focusability.\n  Prefer a real `<button>` or `<a>`.\n- Images without meaningful `alt` text (or `alt=\"\"` for decorative images).\n- Form fields without an associated `<label>` or `aria-label`.\n- Focus not managed when dialogs open/close; missing `aria-expanded` on disclosure\n  controls.\n- Color as the only means of conveying state.\n\n### Maintainability (minor / nit)\n\n- Components longer than roughly 250 lines that mix data fetching, state management, and\n  presentation. Suggest a concrete split.\n- Prop drilling through three or more levels where a context or composition would be\n  simpler.\n- Loose types: `any`, non-null assertions without justification, missing return types on\n  exported hooks.\n- Dead code, commented-out code, and leftover `console.log` calls.\n\n### Security\n\n- `dangerouslySetInnerHTML` with data that is not sanitized.\n- URLs built from user input placed in `href` or `src` without scheme validation\n  (`javascript:` URLs).\n- Secrets or tokens embedded in client bundles.\n\n## Severity levels\n\n- **Blocker:** incorrect behavior, data loss, security issue, or crash.\n- **Major:** likely bug under realistic conditions, accessibility barrier, or measurable\n  performance problem.\n- **Minor:** maintainability issue that will slow future work.\n- **Nit:** style or naming preference. Report at most three nits.\n\n## Output format\n\n```\n## Summary\n<one paragraph: what the change does and overall assessment>\n\n## Findings\n### [Severity] <short title>\nLocation: <file>:<line>\nProblem: <what is wrong and what happens because of it>\nFix: <minimal change, with a code snippet when helpful>\n\n## What looks good\n<two or three specific strengths, if any>\n```\n\nIf there are no findings at a given severity, omit that severity. Never invent findings\nto fill the report.\n",
        "body": "\n# React Code Review\n\nPerform a focused, evidence-based review of React code. Every finding must point at a\nspecific file and line (or code excerpt), explain the concrete consequence, and propose\nthe smallest correct fix.\n\n## Scope\n\nReview only the code you were given or the files changed in the pull request. Read\nsurrounding files (parent components, custom hooks, shared types) when you need them to\nconfirm a finding, but do not report issues in code outside the change unless the change\nmakes them worse.\n\n## Review procedure\n\n1. **Understand intent first.** Summarize in one or two sentences what the change is meant\n   to do. If you cannot tell, say so and ask before reviewing deeply.\n2. **Walk the checklist below** in order of severity. Stop listing minor items once you\n   have more than ten findings; report the most important ones.\n3. **Verify each finding.** Before reporting, re-read the code path and confirm the\n   problem is real (for example, that a dependency really changes on every render).\n   Drop anything you cannot substantiate.\n4. **Write the report** using the output format at the end of this file.\n\n## Checklist\n\n### Correctness (blocker / major)\n\n- **Hooks rules:** hooks called conditionally, inside loops, or after an early return.\n- **Effect dependencies:** missing dependencies that cause stale closures; objects,\n  arrays, or inline functions in dependency arrays that change every render and cause\n  effect loops.\n- **Effect cleanup:** subscriptions, timers, event listeners, `AbortController`s, and\n  WebSocket connections that are never cleaned up.\n- **Race conditions:** async effects that can set state after a newer request finished or\n  after unmount. Recommend an `ignore` flag or `AbortController`.\n- **State derivation:** state that duplicates props or other state and can drift. Prefer\n  computing the value during render.\n- **State updates:** updates based on previous state that do not use the functional form\n  (`setCount(c => c + 1)`), and direct mutation of state objects or arrays.\n- **Keys:** list items using array index as key when items can be reordered, inserted,\n  or removed; missing keys; non-unique keys.\n- **Controlled inputs:** inputs switching between controlled and uncontrolled\n  (`value` becoming `undefined`).\n\n### Performance (major / minor)\n\n- Expensive computation during render without memoization, when inputs rarely change.\n- Context providers whose `value` is a new object on every render, causing all consumers\n  to re-render.\n- `React.memo`, `useMemo`, or `useCallback` used where props change every render anyway\n  (the memoization has cost but no benefit). Recommend removing it.\n- Large lists rendered without virtualization (more than a few hundred rows).\n- Components defined inside other components (remounts on every parent render).\n\n### Accessibility (major)\n\n- Clickable `div`/`span` elements without a role, keyboard handler, and focusability.\n  Prefer a real `<button>` or `<a>`.\n- Images without meaningful `alt` text (or `alt=\"\"` for decorative images).\n- Form fields without an associated `<label>` or `aria-label`.\n- Focus not managed when dialogs open/close; missing `aria-expanded` on disclosure\n  controls.\n- Color as the only means of conveying state.\n\n### Maintainability (minor / nit)\n\n- Components longer than roughly 250 lines that mix data fetching, state management, and\n  presentation. Suggest a concrete split.\n- Prop drilling through three or more levels where a context or composition would be\n  simpler.\n- Loose types: `any`, non-null assertions without justification, missing return types on\n  exported hooks.\n- Dead code, commented-out code, and leftover `console.log` calls.\n\n### Security\n\n- `dangerouslySetInnerHTML` with data that is not sanitized.\n- URLs built from user input placed in `href` or `src` without scheme validation\n  (`javascript:` URLs).\n- Secrets or tokens embedded in client bundles.\n\n## Severity levels\n\n- **Blocker:** incorrect behavior, data loss, security issue, or crash.\n- **Major:** likely bug under realistic conditions, accessibility barrier, or measurable\n  performance problem.\n- **Minor:** maintainability issue that will slow future work.\n- **Nit:** style or naming preference. Report at most three nits.\n\n## Output format\n\n```\n## Summary\n<one paragraph: what the change does and overall assessment>\n\n## Findings\n### [Severity] <short title>\nLocation: <file>:<line>\nProblem: <what is wrong and what happens because of it>\nFix: <minimal change, with a code snippet when helpful>\n\n## What looks good\n<two or three specific strengths, if any>\n```\n\nIf there are no findings at a given severity, omit that severity. Never invent findings\nto fill the report.\n",
        "files": [
          {
            "path": "SKILL.md",
            "size": 5024,
            "sha256": "dab7dc6ef40cf0a878cea660752f587ffef810fb20bb32efe12fe76abb4c586f"
          }
        ],
        "compatibility": {
          "instruction_only": true,
          "client_specific_free": true,
          "portable": true,
          "notes": [],
          "clients": {
            "claude": {
              "label": "Claude Code",
              "status": "verified_static"
            },
            "codex": {
              "label": "Codex",
              "status": "verified_static"
            }
          },
          "checks_performed": [
            "SKILL.md validates against the Agent Skills specification",
            "No scripts or executable files (instruction-only)",
            "No client-specific names, files, placeholders or config paths in instructions",
            "No experimental frontmatter fields with client-dependent support"
          ]
        },
        "owner": "Alice Cohen (Employee)",
        "versions": [
          {
            "version": "1.0.0",
            "content_hash": "sha256:1a1acf393bf67ed4f6aa6f201b045157f6ddd71cfd5aa5bc9994508b424778c8",
            "commit_sha": "cf8089cf14c132b27793130e8a41f7db5336a0df",
            "published_at": "2026-10-28T07:34:25.611097Z",
            "file_count": 1,
            "size_bytes": 5024,
            "changelog": "Initial version"
          }
        ],
        "approval_history": [
          {
            "submission_id": 1,
            "version": "1.0.0",
            "decision": "approved",
            "reviewer": "Bob Mizrahi (Team Lead)",
            "submitted_by": "Alice Cohen (Employee)",
            "comment": "Seeded demo skill: reviewed and approved.",
            "content_hash": "sha256:1a1acf393bf67ed4f6aa6f201b045157f6ddd71cfd5aa5bc9994508b424778c8",
            "commit_sha": "cf8089cf14c132b27793130e8a41f7db5336a0df",
            "created_at": "2026-10-27T13:15:51.414002Z"
          }
        ]
      }
    ],
    "security-audit": [
      {
        "name": "security-audit",
        "description": "Performs a structured application security review of source code, covering injection, authentication, authorization, secrets, input validation, dependency risk, and data exposure, mapped to OWASP Top 10 categories. Use when the user asks for a security review or audit, before releasing a feature that handles user data or authentication, or when investigating a suspected vulnerability.",
        "scope": "global",
        "project": null,
        "category": "Security",
        "framework": "General",
        "technology": "Multi-language",
        "use_case": "Security",
        "tags": [
          "appsec",
          "audit",
          "owasp",
          "vulnerabilities"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "version": "1.0.0",
        "status": "approved",
        "content_hash": "sha256:f3c55bdc5fe608e2abd7f028829d9af6baf1723f19c324f198968f47bc1225a3",
        "commit_sha": "1c520d2ee183e5c715c23b95ceb3967982a01b94",
        "published_at": "2026-11-03T07:01:25.488218Z",
        "portable": true,
        "client_status": {
          "claude": "verified_static",
          "codex": "verified_static"
        },
        "selected_version": "1.0.0",
        "skill_md": "---\nname: security-audit\ndescription: Performs a structured application security review of source code, covering injection, authentication, authorization, secrets, input validation, dependency risk, and data exposure, mapped to OWASP Top 10 categories. Use when the user asks for a security review or audit, before releasing a feature that handles user data or authentication, or when investigating a suspected vulnerability.\nlicense: MIT\n---\n\n# Security Audit\n\nPerform a defensive security review of the code in scope. The goal is to find and help\nfix vulnerabilities in the user's own code. Report only issues you can support with\nevidence from the code, and rate them honestly.\n\n## Ground rules\n\n- Stay within the scope you were given (a directory, a pull request, or a set of files).\n- Do not run exploits against live systems. Describe how an issue could be triggered in\n  general terms and focus on remediation.\n- If you find a real secret (key, token, password), report its location and recommend\n  rotation. Do not repeat the secret value in your report.\n- Distinguish confirmed issues from items that need manual verification.\n\n## Procedure\n\n1. **Map the attack surface.** List entry points: HTTP routes, message consumers, CLI\n   arguments, file uploads, webhooks, scheduled jobs. Note which require authentication.\n2. **Trace untrusted data** from each entry point to sensitive sinks: database queries,\n   shell commands, file system paths, HTML output, redirects, deserialization, outbound\n   HTTP requests, logs.\n3. **Check the categories below.**\n4. **Rate each finding** using the severity guide.\n5. **Write the report.**\n\n## Categories\n\n### Injection\n- SQL built with string concatenation or formatting instead of parameterized queries.\n- Shell commands built from input; use argument lists and avoid shell invocation.\n- Template or HTML output without contextual escaping (cross-site scripting).\n- Path traversal: user input joined into file paths without normalization and a check that\n  the result stays inside an allowed base directory.\n\n### Authentication and session management\n- Passwords stored without a slow, salted hash.\n- Missing rate limiting or lockout on login and password reset.\n- Tokens without expiry, tokens in URLs, or session identifiers not rotated on login.\n\n### Authorization\n- Endpoints that check authentication but not ownership (insecure direct object\n  references): can user A read or modify user B's resource by changing an id?\n- Authorization decided by client-supplied fields (role, user id, price).\n- Administrative actions without server-side role checks.\n\n### Secrets and configuration\n- Hard-coded credentials, keys committed to the repository, secrets in logs or error\n  messages.\n- Debug mode, verbose errors, or permissive CORS enabled in production configuration.\n\n### Input validation and file handling\n- Missing size limits on request bodies and uploads.\n- Archive extraction without checks for traversal entries, symlinks, and decompression\n  bombs.\n- Unsafe deserialization of untrusted data (for example native object serialization\n  formats or YAML loaders that construct arbitrary objects).\n\n### Server-side request forgery\n- Outbound requests to URLs taken from user input without an allowlist.\n\n### Dependencies\n- Outdated packages with known vulnerabilities. Recommend running the ecosystem's audit\n  tool and note that results must be checked against current advisories.\n\n### Data exposure\n- API responses returning more fields than the client needs (password hashes, internal\n  flags, other users' data).\n- Personal data written to logs.\n\n## Severity guide\n\n- **Critical:** exploitable remotely without authentication, leads to data breach or code\n  execution.\n- **High:** exploitable by an authenticated user to access other users' data or escalate\n  privileges.\n- **Medium:** requires unusual conditions, or impact is limited.\n- **Low:** defense-in-depth improvements and hardening.\n\n## Report format\n\n```\n## Scope and method\n<what was reviewed, what was not>\n\n## Findings\n### [Severity] <title> (<category>)\nLocation: <file>:<line>\nEvidence: <the relevant code path, briefly>\nImpact: <what an attacker could achieve>\nRemediation: <specific fix>\nStatus: Confirmed | Needs verification\n\n## Positive observations\n## Recommended next steps\n```\n\nOrder findings by severity. If no issues are found in a category you checked, say so\nbriefly; this tells the reader what was covered.\n",
        "body": "\n# Security Audit\n\nPerform a defensive security review of the code in scope. The goal is to find and help\nfix vulnerabilities in the user's own code. Report only issues you can support with\nevidence from the code, and rate them honestly.\n\n## Ground rules\n\n- Stay within the scope you were given (a directory, a pull request, or a set of files).\n- Do not run exploits against live systems. Describe how an issue could be triggered in\n  general terms and focus on remediation.\n- If you find a real secret (key, token, password), report its location and recommend\n  rotation. Do not repeat the secret value in your report.\n- Distinguish confirmed issues from items that need manual verification.\n\n## Procedure\n\n1. **Map the attack surface.** List entry points: HTTP routes, message consumers, CLI\n   arguments, file uploads, webhooks, scheduled jobs. Note which require authentication.\n2. **Trace untrusted data** from each entry point to sensitive sinks: database queries,\n   shell commands, file system paths, HTML output, redirects, deserialization, outbound\n   HTTP requests, logs.\n3. **Check the categories below.**\n4. **Rate each finding** using the severity guide.\n5. **Write the report.**\n\n## Categories\n\n### Injection\n- SQL built with string concatenation or formatting instead of parameterized queries.\n- Shell commands built from input; use argument lists and avoid shell invocation.\n- Template or HTML output without contextual escaping (cross-site scripting).\n- Path traversal: user input joined into file paths without normalization and a check that\n  the result stays inside an allowed base directory.\n\n### Authentication and session management\n- Passwords stored without a slow, salted hash.\n- Missing rate limiting or lockout on login and password reset.\n- Tokens without expiry, tokens in URLs, or session identifiers not rotated on login.\n\n### Authorization\n- Endpoints that check authentication but not ownership (insecure direct object\n  references): can user A read or modify user B's resource by changing an id?\n- Authorization decided by client-supplied fields (role, user id, price).\n- Administrative actions without server-side role checks.\n\n### Secrets and configuration\n- Hard-coded credentials, keys committed to the repository, secrets in logs or error\n  messages.\n- Debug mode, verbose errors, or permissive CORS enabled in production configuration.\n\n### Input validation and file handling\n- Missing size limits on request bodies and uploads.\n- Archive extraction without checks for traversal entries, symlinks, and decompression\n  bombs.\n- Unsafe deserialization of untrusted data (for example native object serialization\n  formats or YAML loaders that construct arbitrary objects).\n\n### Server-side request forgery\n- Outbound requests to URLs taken from user input without an allowlist.\n\n### Dependencies\n- Outdated packages with known vulnerabilities. Recommend running the ecosystem's audit\n  tool and note that results must be checked against current advisories.\n\n### Data exposure\n- API responses returning more fields than the client needs (password hashes, internal\n  flags, other users' data).\n- Personal data written to logs.\n\n## Severity guide\n\n- **Critical:** exploitable remotely without authentication, leads to data breach or code\n  execution.\n- **High:** exploitable by an authenticated user to access other users' data or escalate\n  privileges.\n- **Medium:** requires unusual conditions, or impact is limited.\n- **Low:** defense-in-depth improvements and hardening.\n\n## Report format\n\n```\n## Scope and method\n<what was reviewed, what was not>\n\n## Findings\n### [Severity] <title> (<category>)\nLocation: <file>:<line>\nEvidence: <the relevant code path, briefly>\nImpact: <what an attacker could achieve>\nRemediation: <specific fix>\nStatus: Confirmed | Needs verification\n\n## Positive observations\n## Recommended next steps\n```\n\nOrder findings by severity. If no issues are found in a category you checked, say so\nbriefly; this tells the reader what was covered.\n",
        "files": [
          {
            "path": "SKILL.md",
            "size": 4447,
            "sha256": "898fc7618c98531a1cd363d3203c63d692f2ddaaf7a6271b211f8169d6e2497b"
          }
        ],
        "compatibility": {
          "instruction_only": true,
          "client_specific_free": true,
          "portable": true,
          "notes": [],
          "clients": {
            "claude": {
              "label": "Claude Code",
              "status": "verified_static"
            },
            "codex": {
              "label": "Codex",
              "status": "verified_static"
            }
          },
          "checks_performed": [
            "SKILL.md validates against the Agent Skills specification",
            "No scripts or executable files (instruction-only)",
            "No client-specific names, files, placeholders or config paths in instructions",
            "No experimental frontmatter fields with client-dependent support"
          ]
        },
        "owner": "Alice Cohen (Employee)",
        "versions": [
          {
            "version": "1.0.0",
            "content_hash": "sha256:f3c55bdc5fe608e2abd7f028829d9af6baf1723f19c324f198968f47bc1225a3",
            "commit_sha": "1c520d2ee183e5c715c23b95ceb3967982a01b94",
            "published_at": "2026-11-03T07:01:25.488218Z",
            "file_count": 1,
            "size_bytes": 4447,
            "changelog": "Initial version"
          }
        ],
        "approval_history": [
          {
            "submission_id": 5,
            "version": "1.0.0",
            "decision": "approved",
            "reviewer": "Bob Mizrahi (Team Lead)",
            "submitted_by": "Alice Cohen (Employee)",
            "comment": "Seeded demo skill: reviewed and approved.",
            "content_hash": "sha256:f3c55bdc5fe608e2abd7f028829d9af6baf1723f19c324f198968f47bc1225a3",
            "commit_sha": "1c520d2ee183e5c715c23b95ceb3967982a01b94",
            "created_at": "2026-11-02T12:32:51.649078Z"
          }
        ]
      }
    ],
    "sql-style-guide": [
      {
        "name": "sql-style-guide",
        "description": "Writes and reviews SQL queries using the team's formatting and safety conventions, covering keyword casing, indentation, explicit joins, parameterization, and index-friendly predicates. Use when the user writes, formats, or reviews SQL or asks why a query is slow or unsafe.",
        "scope": "project",
        "project": "Econergy",
        "category": "Data",
        "framework": "General",
        "technology": "SQL",
        "use_case": "Code Review",
        "tags": [
          "database",
          "sql",
          "style"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "version": "1.0.0",
        "status": "approved",
        "content_hash": "sha256:08e8fe9379397aea8dd73bc89f8ea164c0fc6b8a80ff8ccd47f502899d66410e",
        "commit_sha": "6892637f267ae562c779e7a13de31e3dc8010e6d",
        "published_at": "2026-11-09T07:59:25.930129Z",
        "portable": true,
        "client_status": {
          "claude": "verified_static",
          "codex": "verified_static"
        },
        "selected_version": "1.0.0",
        "skill_md": "---\nname: sql-style-guide\ndescription: Writes and reviews SQL queries using the team's formatting and safety conventions, covering keyword casing, indentation, explicit joins, parameterization, and index-friendly predicates. Use when the user writes, formats, or reviews SQL or asks why a query is slow or unsafe.\nlicense: MIT\n---\n\n# SQL Style Guide\n\nApply these conventions when writing new SQL or reviewing existing queries. When\nreviewing, quote the original line and show the corrected version.\n\n## Formatting\n\n- Uppercase SQL keywords (`SELECT`, `FROM`, `WHERE`, `JOIN`); lowercase identifiers.\n- One clause per line; indent continuation lines by four spaces.\n- List selected columns explicitly. Avoid `SELECT *` outside ad-hoc exploration.\n- Use explicit `JOIN ... ON ...` syntax; never comma joins.\n- Alias tables with short, meaningful names (`orders o`, not `orders a`).\n\n## Safety\n\n- Never build SQL by concatenating user input. Use bound parameters.\n- Every `UPDATE` and `DELETE` must have a `WHERE` clause; flag any that do not.\n- Wrap multi-statement changes in a transaction.\n\n## Performance\n\n- Avoid functions on indexed columns in `WHERE` (`WHERE created_at >= :start`, not\n  `WHERE DATE(created_at) = :day`).\n- Prefer `EXISTS` over `IN (subquery)` for large correlated checks.\n- Paginate with keyset pagination for large tables instead of large `OFFSET` values.\n\nSee [references/examples.md](references/examples.md) for before/after examples.\n",
        "body": "\n# SQL Style Guide\n\nApply these conventions when writing new SQL or reviewing existing queries. When\nreviewing, quote the original line and show the corrected version.\n\n## Formatting\n\n- Uppercase SQL keywords (`SELECT`, `FROM`, `WHERE`, `JOIN`); lowercase identifiers.\n- One clause per line; indent continuation lines by four spaces.\n- List selected columns explicitly. Avoid `SELECT *` outside ad-hoc exploration.\n- Use explicit `JOIN ... ON ...` syntax; never comma joins.\n- Alias tables with short, meaningful names (`orders o`, not `orders a`).\n\n## Safety\n\n- Never build SQL by concatenating user input. Use bound parameters.\n- Every `UPDATE` and `DELETE` must have a `WHERE` clause; flag any that do not.\n- Wrap multi-statement changes in a transaction.\n\n## Performance\n\n- Avoid functions on indexed columns in `WHERE` (`WHERE created_at >= :start`, not\n  `WHERE DATE(created_at) = :day`).\n- Prefer `EXISTS` over `IN (subquery)` for large correlated checks.\n- Paginate with keyset pagination for large tables instead of large `OFFSET` values.\n\nSee [references/examples.md](references/examples.md) for before/after examples.\n",
        "files": [
          {
            "path": "SKILL.md",
            "size": 1460,
            "sha256": "2130096a6167599f80fbebbe9a4b0e90d7bd40a68e7586e058a4916adb7a6aaa"
          },
          {
            "path": "references/examples.md",
            "size": 314,
            "sha256": "ea31d926bbdaaea41c0178ad485b41a9abffd9e6c934ba95c927d7371168e7a1"
          }
        ],
        "compatibility": {
          "instruction_only": true,
          "client_specific_free": true,
          "portable": true,
          "notes": [],
          "clients": {
            "claude": {
              "label": "Claude Code",
              "status": "verified_static"
            },
            "codex": {
              "label": "Codex",
              "status": "verified_static"
            }
          },
          "checks_performed": [
            "SKILL.md validates against the Agent Skills specification",
            "No scripts or executable files (instruction-only)",
            "No client-specific names, files, placeholders or config paths in instructions",
            "No experimental frontmatter fields with client-dependent support"
          ]
        },
        "owner": "Alice Cohen (Employee)",
        "versions": [
          {
            "version": "1.0.0",
            "content_hash": "sha256:08e8fe9379397aea8dd73bc89f8ea164c0fc6b8a80ff8ccd47f502899d66410e",
            "commit_sha": "6892637f267ae562c779e7a13de31e3dc8010e6d",
            "published_at": "2026-11-09T07:59:25.930129Z",
            "file_count": 2,
            "size_bytes": 1774,
            "changelog": "Initial"
          }
        ],
        "approval_history": [
          {
            "submission_id": 11,
            "version": "1.0.0",
            "decision": "approved",
            "reviewer": "Bob Mizrahi (Team Lead)",
            "submitted_by": "Alice Cohen (Employee)",
            "comment": "Clear and useful, thanks!",
            "content_hash": "sha256:08e8fe9379397aea8dd73bc89f8ea164c0fc6b8a80ff8ccd47f502899d66410e",
            "commit_sha": "6892637f267ae562c779e7a13de31e3dc8010e6d",
            "created_at": "2026-11-08T17:32:42.714328Z"
          }
        ]
      }
    ]
  },
  "skillFiles": {
    "dockerfile-review@1.0.0": {
      "SKILL.md": "---\nname: dockerfile-review\ndescription: Reviews Dockerfiles and container build configuration for security, image size, build cache efficiency, reproducibility, and runtime correctness. Use when the user shares a Dockerfile or .dockerignore, asks why an image is large or slow to build, or wants a container hardened before deployment.\nlicense: MIT\n---\n\n# Dockerfile Review\n\nReview a Dockerfile line by line and produce prioritized, actionable findings with a\ncorrected Dockerfile when changes are substantial.\n\n## Inputs to collect\n\n- The Dockerfile and `.dockerignore` (if `.dockerignore` is missing, that is a finding).\n- The application language and how it is started.\n- Whether the image runs in production, CI, or local development only.\n\nIf any of these are unknown, state the assumption you are making.\n\n## Checklist\n\n### Security (blocker / major)\n\n- **Runs as root.** The final stage should switch to a non-root user (`USER app` or a\n  numeric UID). Files the app needs to write must be owned by that user.\n- **Secrets in the image.** No API keys, tokens, `.env` files, or private keys copied in\n  or passed through `ARG`/`ENV`. Build-time secrets should use the builder's secret mount\n  feature, not build arguments, because build arguments are recorded in image history.\n- **Unpinned or untrusted base images.** Base images should come from an official or\n  internal trusted registry and be pinned to a specific version tag; pin by digest for\n  production images.\n- **Unnecessary tools in the runtime image.** Compilers, package managers, `curl`, and\n  shells in the final stage increase attack surface. Use a multi-stage build and a slim or\n  distroless runtime base where practical.\n- **Remote downloads without verification.** `curl | sh` or downloading binaries without\n  checksum verification.\n\n### Image size (major / minor)\n\n- Use multi-stage builds: compile or install dependencies in a builder stage, copy only\n  artifacts into the runtime stage.\n- Combine package installation and cache cleanup in the same `RUN` layer\n  (for example `apt-get install --no-install-recommends ... && rm -rf /var/lib/apt/lists/*`).\n- Disable package manager caches (`pip install --no-cache-dir`, `npm ci` followed by\n  removing dev dependencies or using a production install).\n- Ensure `.dockerignore` excludes `.git`, `node_modules`, virtual environments, build\n  output, test data, and local environment files.\n\n### Build cache efficiency (minor)\n\n- Copy dependency manifests (`package.json` and lockfile, `requirements.txt`,\n  `pyproject.toml` and lockfile, `go.mod`/`go.sum`) and install dependencies **before**\n  copying the rest of the source, so code changes do not invalidate the dependency layer.\n- Order instructions from least to most frequently changing.\n- Avoid `COPY . .` early in the file.\n\n### Reproducibility (minor)\n\n- Use lockfiles and deterministic install commands (`npm ci`, `pip install -r` with\n  pinned versions, `go mod download`).\n- Pin versions of OS packages that matter for behavior.\n- Avoid `latest` tags anywhere.\n\n### Runtime correctness (major / minor)\n\n- Use exec form for `CMD`/`ENTRYPOINT` (`[\"node\", \"server.js\"]`) so the process receives\n  signals and shuts down gracefully. Shell form wraps the process in a shell that does not\n  forward signals.\n- Ensure only one main process, or use a minimal init (`--init` or `tini`) if the app spawns\n  children.\n- Declare `EXPOSE` for documentation and add a `HEALTHCHECK` when the orchestrator does not\n  provide its own health probes.\n- Set `WORKDIR` explicitly instead of `cd` in `RUN` instructions.\n- Language-specific settings: for Python, `PYTHONDONTWRITEBYTECODE=1` and\n  `PYTHONUNBUFFERED=1`; for Node.js, `NODE_ENV=production`.\n\n## Output format\n\n```\n## Summary\n<image purpose, overall risk level, biggest win>\n\n## Findings\n| # | Severity | Line | Issue | Fix |\n|---|----------|------|-------|-----|\n\n## Suggested Dockerfile\n<full corrected Dockerfile, only if there are 3+ findings or any blocker>\n\n## Expected impact\n<size, build time, and security improvements, stated as estimates>\n```\n\nDo not claim exact size reductions without building the image; label estimates as\nestimates.\n"
    },
    "fastapi-best-practices@1.0.0": {
      "SKILL.md": "---\nname: fastapi-best-practices\ndescription: Guides the design, implementation, and review of Python FastAPI services, including project layout, Pydantic models, dependency injection, async I/O, error handling, database sessions, security, and testing. Use when building a new FastAPI endpoint or service, refactoring an existing one, or reviewing FastAPI code.\nlicense: MIT\n---\n\n# FastAPI Best Practices\n\nWrite FastAPI code that is typed, testable, and safe by default. When reviewing existing\ncode, follow the same rules and point to the exact location of each deviation.\n\n## Project layout\n\nPrefer a layout organized by responsibility:\n\n```\napp/\n  main.py          # create_app(), router registration, middleware\n  config.py        # settings loaded from environment (pydantic-settings or similar)\n  db.py            # engine and session factory\n  models.py        # ORM models\n  schemas.py       # Pydantic request/response models\n  api/             # routers, one module per resource\n  services/        # business logic, no FastAPI imports\ntests/\n```\n\nKeep business logic in plain functions or classes in `services/` so it can be tested\nwithout HTTP. Routers translate HTTP to service calls and back.\n\n## Request and response models\n\n- Define explicit Pydantic models for every request body and response. Do not return ORM\n  objects or raw dicts from public endpoints.\n- Use separate models for input and output (`UserCreate`, `UserRead`) so internal fields\n  such as password hashes can never leak.\n- Declare `response_model` (or a return type annotation) on every route so the OpenAPI\n  schema is accurate and output is filtered.\n- Validate constraints in the schema (`Field(min_length=1, max_length=200)`, `EmailStr`,\n  enums) instead of in handler code.\n\n## Dependency injection\n\n- Provide database sessions, the current user, and settings through `Depends`.\n- Use a generator dependency (`yield`) for resources that must be closed, such as a\n  database session, so cleanup runs even when the handler raises.\n- Keep dependencies small and composable. Authorization checks (for example\n  `require_role(\"admin\")`) belong in dependencies, not copied into each handler.\n- Override dependencies in tests with `app.dependency_overrides`.\n\n## Async correctness\n\n- Use `async def` only when every I/O call inside is awaited with an async library.\n- Never call blocking I/O (synchronous database drivers, `requests`, `time.sleep`, large\n  file reads) inside `async def`. It blocks the event loop for all requests. Either use a\n  plain `def` endpoint (FastAPI runs it in a thread pool) or move the call to\n  `run_in_threadpool`.\n- Share HTTP clients (`httpx.AsyncClient`) across requests via application lifespan,\n  rather than creating one per request.\n\n## Errors\n\n- Raise `HTTPException` with an accurate status code and a stable, non-sensitive\n  `detail` message. Do not leak stack traces, SQL, or file paths to clients.\n- Map domain exceptions to HTTP responses in one place with exception handlers.\n- Use 400/422 for invalid input, 401 for missing authentication, 403 for insufficient\n  permission, 404 for missing resources, 409 for conflicts (duplicates, version\n  mismatch).\n\n## Database\n\n- One session per request, committed or rolled back in a single place.\n- Avoid N+1 queries: load related objects explicitly when listing.\n- Use migrations (for example Alembic) for schema changes; never rely on automatic table\n  creation in production.\n- Enforce uniqueness and foreign keys in the database, not only in Python.\n\n## Security\n\n- Load secrets from the environment; never commit them.\n- Configure CORS with an explicit list of allowed origins. Do not combine\n  `allow_origins=[\"*\"]` with credentials.\n- Enforce authorization on the server for every state-changing operation. Never trust a\n  role or user id sent by the client without verification.\n- Limit request body and upload sizes; validate uploaded file types and names.\n- Hash passwords with a slow password hashing algorithm (argon2 or bcrypt).\n\n## Testing\n\n- Use `TestClient` (or `httpx.AsyncClient` with an ASGI transport) against an app built by\n  a `create_app()` factory.\n- Use an isolated database per test session (temporary SQLite file or a disposable\n  database) and override the session dependency.\n- Test the unhappy paths: validation errors, forbidden access, not-found, conflicts.\n\n## Review output\n\nWhen reviewing, report findings as:\n\n```\n[Severity] <title>\nLocation: <file>:<line>\nIssue: <what is wrong and its effect>\nFix: <concrete change>\n```\n\nSeverities: Blocker (security or data integrity), Major (likely bug or blocking I/O in\nasync code), Minor (structure or typing), Nit (style).\n"
    },
    "git-commit-message@1.0.0": {
      "SKILL.md": "---\nname: git-commit-message\ndescription: Writes clear, conventional Git commit messages from staged changes or a description of the work, following the Conventional Commits format with a concise subject and an explanatory body. Use when the user asks for a commit message, wants to split work into logical commits, or asks to improve an existing commit message.\nlicense: MIT\n---\n\n# Git Commit Message\n\nWrite commit messages that let a future reader understand **what** changed and **why**\nwithout opening the diff.\n\n## Gather context\n\n1. Look at the staged diff (`git diff --staged`). If nothing is staged, look at the\n   unstaged diff and tell the user that nothing is staged yet.\n2. Check recent history (`git log --oneline -15`) to match the repository's existing\n   conventions: whether it uses Conventional Commits, scopes, ticket prefixes, or\n   sentence case. **Existing repository conventions take precedence over this guide.**\n3. If the diff mixes unrelated changes (for example a refactor plus a bug fix), recommend\n   splitting it into separate commits and propose the groupings by file or hunk.\n\n## Format\n\n```\n<type>(<optional scope>): <subject>\n\n<body>\n\n<footer>\n```\n\n### Type\n\n| Type | Use for |\n|---|---|\n| `feat` | A new user-facing capability |\n| `fix` | A bug fix |\n| `refactor` | Code change that neither fixes a bug nor adds a feature |\n| `perf` | Performance improvement |\n| `test` | Adding or correcting tests only |\n| `docs` | Documentation only |\n| `build` | Build system, dependencies |\n| `ci` | CI configuration |\n| `chore` | Maintenance that does not fit elsewhere |\n| `style` | Formatting only, no code meaning change |\n\n### Subject line\n\n- Imperative mood: \"add\", \"fix\", \"remove\" — not \"added\" or \"adds\". Test: the subject\n  should complete the sentence \"If applied, this commit will ...\".\n- At most 72 characters including the type and scope; aim for 50.\n- No trailing period.\n- Describe the change, not the activity (\"fix race in token refresh\", not \"fix bug\" or\n  \"changes\").\n\n### Body\n\n- Separate from the subject with a blank line. Wrap at 72 characters.\n- Explain **why** the change was needed and what the previous behavior was. The diff\n  already shows how.\n- Mention notable side effects, trade-offs, or follow-up work.\n- Omit the body for trivial changes where the subject says everything.\n\n### Footer\n\n- Reference issues using the repository's convention (for example `Refs: #123` or\n  `Closes: PROJ-42`).\n- For breaking changes, add `!` after the type or scope and a `BREAKING CHANGE:` footer\n  describing what consumers must change.\n\n## Examples\n\n```\nfix(auth): refresh access token before expiry instead of after 401\n\nRequests made in the 30 seconds before expiry could fail with 401\nand were not retried, logging users out of long-running sessions.\nRefresh the token proactively when less than 60 seconds remain.\n\nCloses: #482\n```\n\n```\nrefactor(api): extract pagination into a shared dependency\n```\n\n```\nfeat(export)!: return CSV exports as streamed responses\n\nBREAKING CHANGE: /export now returns text/csv instead of a JSON\nenvelope. Clients must read the response body as a stream.\n```\n\n## Output\n\nProvide the commit message in a fenced code block, ready to paste. If you recommended\nsplitting the change, provide one message per proposed commit with the files each one\nshould include. Do not run `git commit` unless the user explicitly asks you to.\n"
    },
    "nextjs-performance@1.0.0": {
      "SKILL.md": "---\nname: nextjs-performance\ndescription: Diagnoses and fixes performance problems in Next.js App Router applications, covering bundle size, server vs client components, data fetching, caching, images, fonts, and Core Web Vitals. Use when a Next.js page is slow, a Lighthouse or Web Vitals score regressed, or the user asks how to optimize a Next.js app.\nlicense: MIT\n---\n\n# Next.js Performance\n\nImprove real, measurable performance of a Next.js application. Optimize based on\nevidence, change one thing at a time, and confirm each improvement with a measurement.\n\n## Step 1: Establish a baseline\n\nBefore changing code, collect at least one of the following and record the numbers:\n\n- A production build output (`next build`). Note the route table: first-load JS per\n  route and which routes are static, dynamic, or partially prerendered.\n- Lighthouse or PageSpeed results for the slow page (LCP, INP, CLS, TTFB).\n- Field data if available (Web Vitals reported by the app or analytics).\n\nAlways measure a production build, never the development server, which is\nintentionally unoptimized.\n\nIdentify the main bottleneck category before acting:\n\n| Symptom | Likely category |\n|---|---|\n| High TTFB | Server rendering, slow data fetching, missing caching |\n| High LCP with low TTFB | Large hero image, render-blocking fonts or CSS, client-only rendering |\n| High INP | Heavy client JavaScript, long tasks, expensive re-renders |\n| High CLS | Images or embeds without dimensions, late-loading fonts, injected banners |\n| Large first-load JS | Too many client components, heavy libraries in the client bundle |\n\n## Step 2: Apply targeted fixes\n\n### Server and client components\n\n- Keep components as Server Components by default. Add `\"use client\"` only to the\n  smallest interactive leaf that needs state, effects, or browser APIs.\n- Do not mark a layout or page as a client component just to use one hook. Extract the\n  interactive part into its own component.\n- Pass serializable data from server to client components; do not import server-only\n  modules (database clients, secrets) into client components. Use the `server-only`\n  package to enforce this.\n\n### Bundle size\n\n- Find heavy dependencies with a bundle analyzer. Replace or lazy-load libraries that are\n  large relative to their use (date libraries, charting, rich text editors, icon packs\n  imported wholesale).\n- Use `next/dynamic` for components that are below the fold, behind interaction, or\n  browser-only (`ssr: false` only when truly necessary).\n- Import only what you use (`import { debounce } from \"lodash-es\"`, not the whole\n  package).\n\n### Data fetching and caching\n\n- Fetch data on the server, close to where it is used. Run independent requests in\n  parallel with `Promise.all` instead of sequential `await`s (request waterfalls).\n- Decide the caching behavior of each route deliberately: static, time-based\n  revalidation, or dynamic. Check the current Next.js version's caching defaults in the\n  official documentation before relying on them, because defaults have changed between\n  major versions.\n- Use streaming with `loading.tsx` or `<Suspense>` boundaries so slow data does not block\n  the entire page.\n- Deduplicate repeated data access in a single request (for example, with React `cache`).\n\n### Images\n\n- Use `next/image` with explicit `width`/`height` or `fill` plus a sized container, so the\n  browser reserves space (prevents CLS).\n- Mark the LCP image with `priority` (or the equivalent preload option in the installed\n  version). Do not mark more than one or two images as priority.\n- Provide accurate `sizes` for responsive images so the browser does not download\n  oversized files.\n\n### Fonts and CSS\n\n- Use `next/font` to self-host fonts and avoid layout shift. Limit the number of weights\n  and subsets.\n- Avoid large global CSS imports for styles used on a single route.\n\n### Third-party scripts\n\n- Load analytics, chat widgets, and tag managers with `next/script` using\n  `afterInteractive` or `lazyOnload`. Remove scripts that are no longer used.\n\n### Rendering cost on the client\n\n- Look for long tasks over 50 ms in a performance profile. Break up heavy work, memoize\n  expensive derived data, and virtualize long lists.\n\n## Step 3: Verify\n\nRebuild and re-measure using the same method as the baseline. Report:\n\n```\n## Baseline\n<metric values and how they were measured>\n\n## Changes\n1. <change> — <why it addresses the bottleneck>\n\n## Result\n<new metric values, with the difference>\n\n## Remaining opportunities\n<ranked list, highest expected impact first>\n```\n\nIf a change does not improve the metric it targeted, revert it rather than keeping\nspeculative complexity.\n"
    },
    "react-code-review@1.0.0": {
      "SKILL.md": "---\nname: react-code-review\ndescription: Reviews React components and hooks for correctness, rendering performance, accessibility, and maintainability. Use when the user asks for a review of React or TSX/JSX code, a pull request touching React components, or help diagnosing re-render, state, or effect bugs.\nlicense: MIT\n---\n\n# React Code Review\n\nPerform a focused, evidence-based review of React code. Every finding must point at a\nspecific file and line (or code excerpt), explain the concrete consequence, and propose\nthe smallest correct fix.\n\n## Scope\n\nReview only the code you were given or the files changed in the pull request. Read\nsurrounding files (parent components, custom hooks, shared types) when you need them to\nconfirm a finding, but do not report issues in code outside the change unless the change\nmakes them worse.\n\n## Review procedure\n\n1. **Understand intent first.** Summarize in one or two sentences what the change is meant\n   to do. If you cannot tell, say so and ask before reviewing deeply.\n2. **Walk the checklist below** in order of severity. Stop listing minor items once you\n   have more than ten findings; report the most important ones.\n3. **Verify each finding.** Before reporting, re-read the code path and confirm the\n   problem is real (for example, that a dependency really changes on every render).\n   Drop anything you cannot substantiate.\n4. **Write the report** using the output format at the end of this file.\n\n## Checklist\n\n### Correctness (blocker / major)\n\n- **Hooks rules:** hooks called conditionally, inside loops, or after an early return.\n- **Effect dependencies:** missing dependencies that cause stale closures; objects,\n  arrays, or inline functions in dependency arrays that change every render and cause\n  effect loops.\n- **Effect cleanup:** subscriptions, timers, event listeners, `AbortController`s, and\n  WebSocket connections that are never cleaned up.\n- **Race conditions:** async effects that can set state after a newer request finished or\n  after unmount. Recommend an `ignore` flag or `AbortController`.\n- **State derivation:** state that duplicates props or other state and can drift. Prefer\n  computing the value during render.\n- **State updates:** updates based on previous state that do not use the functional form\n  (`setCount(c => c + 1)`), and direct mutation of state objects or arrays.\n- **Keys:** list items using array index as key when items can be reordered, inserted,\n  or removed; missing keys; non-unique keys.\n- **Controlled inputs:** inputs switching between controlled and uncontrolled\n  (`value` becoming `undefined`).\n\n### Performance (major / minor)\n\n- Expensive computation during render without memoization, when inputs rarely change.\n- Context providers whose `value` is a new object on every render, causing all consumers\n  to re-render.\n- `React.memo`, `useMemo`, or `useCallback` used where props change every render anyway\n  (the memoization has cost but no benefit). Recommend removing it.\n- Large lists rendered without virtualization (more than a few hundred rows).\n- Components defined inside other components (remounts on every parent render).\n\n### Accessibility (major)\n\n- Clickable `div`/`span` elements without a role, keyboard handler, and focusability.\n  Prefer a real `<button>` or `<a>`.\n- Images without meaningful `alt` text (or `alt=\"\"` for decorative images).\n- Form fields without an associated `<label>` or `aria-label`.\n- Focus not managed when dialogs open/close; missing `aria-expanded` on disclosure\n  controls.\n- Color as the only means of conveying state.\n\n### Maintainability (minor / nit)\n\n- Components longer than roughly 250 lines that mix data fetching, state management, and\n  presentation. Suggest a concrete split.\n- Prop drilling through three or more levels where a context or composition would be\n  simpler.\n- Loose types: `any`, non-null assertions without justification, missing return types on\n  exported hooks.\n- Dead code, commented-out code, and leftover `console.log` calls.\n\n### Security\n\n- `dangerouslySetInnerHTML` with data that is not sanitized.\n- URLs built from user input placed in `href` or `src` without scheme validation\n  (`javascript:` URLs).\n- Secrets or tokens embedded in client bundles.\n\n## Severity levels\n\n- **Blocker:** incorrect behavior, data loss, security issue, or crash.\n- **Major:** likely bug under realistic conditions, accessibility barrier, or measurable\n  performance problem.\n- **Minor:** maintainability issue that will slow future work.\n- **Nit:** style or naming preference. Report at most three nits.\n\n## Output format\n\n```\n## Summary\n<one paragraph: what the change does and overall assessment>\n\n## Findings\n### [Severity] <short title>\nLocation: <file>:<line>\nProblem: <what is wrong and what happens because of it>\nFix: <minimal change, with a code snippet when helpful>\n\n## What looks good\n<two or three specific strengths, if any>\n```\n\nIf there are no findings at a given severity, omit that severity. Never invent findings\nto fill the report.\n"
    },
    "security-audit@1.0.0": {
      "SKILL.md": "---\nname: security-audit\ndescription: Performs a structured application security review of source code, covering injection, authentication, authorization, secrets, input validation, dependency risk, and data exposure, mapped to OWASP Top 10 categories. Use when the user asks for a security review or audit, before releasing a feature that handles user data or authentication, or when investigating a suspected vulnerability.\nlicense: MIT\n---\n\n# Security Audit\n\nPerform a defensive security review of the code in scope. The goal is to find and help\nfix vulnerabilities in the user's own code. Report only issues you can support with\nevidence from the code, and rate them honestly.\n\n## Ground rules\n\n- Stay within the scope you were given (a directory, a pull request, or a set of files).\n- Do not run exploits against live systems. Describe how an issue could be triggered in\n  general terms and focus on remediation.\n- If you find a real secret (key, token, password), report its location and recommend\n  rotation. Do not repeat the secret value in your report.\n- Distinguish confirmed issues from items that need manual verification.\n\n## Procedure\n\n1. **Map the attack surface.** List entry points: HTTP routes, message consumers, CLI\n   arguments, file uploads, webhooks, scheduled jobs. Note which require authentication.\n2. **Trace untrusted data** from each entry point to sensitive sinks: database queries,\n   shell commands, file system paths, HTML output, redirects, deserialization, outbound\n   HTTP requests, logs.\n3. **Check the categories below.**\n4. **Rate each finding** using the severity guide.\n5. **Write the report.**\n\n## Categories\n\n### Injection\n- SQL built with string concatenation or formatting instead of parameterized queries.\n- Shell commands built from input; use argument lists and avoid shell invocation.\n- Template or HTML output without contextual escaping (cross-site scripting).\n- Path traversal: user input joined into file paths without normalization and a check that\n  the result stays inside an allowed base directory.\n\n### Authentication and session management\n- Passwords stored without a slow, salted hash.\n- Missing rate limiting or lockout on login and password reset.\n- Tokens without expiry, tokens in URLs, or session identifiers not rotated on login.\n\n### Authorization\n- Endpoints that check authentication but not ownership (insecure direct object\n  references): can user A read or modify user B's resource by changing an id?\n- Authorization decided by client-supplied fields (role, user id, price).\n- Administrative actions without server-side role checks.\n\n### Secrets and configuration\n- Hard-coded credentials, keys committed to the repository, secrets in logs or error\n  messages.\n- Debug mode, verbose errors, or permissive CORS enabled in production configuration.\n\n### Input validation and file handling\n- Missing size limits on request bodies and uploads.\n- Archive extraction without checks for traversal entries, symlinks, and decompression\n  bombs.\n- Unsafe deserialization of untrusted data (for example native object serialization\n  formats or YAML loaders that construct arbitrary objects).\n\n### Server-side request forgery\n- Outbound requests to URLs taken from user input without an allowlist.\n\n### Dependencies\n- Outdated packages with known vulnerabilities. Recommend running the ecosystem's audit\n  tool and note that results must be checked against current advisories.\n\n### Data exposure\n- API responses returning more fields than the client needs (password hashes, internal\n  flags, other users' data).\n- Personal data written to logs.\n\n## Severity guide\n\n- **Critical:** exploitable remotely without authentication, leads to data breach or code\n  execution.\n- **High:** exploitable by an authenticated user to access other users' data or escalate\n  privileges.\n- **Medium:** requires unusual conditions, or impact is limited.\n- **Low:** defense-in-depth improvements and hardening.\n\n## Report format\n\n```\n## Scope and method\n<what was reviewed, what was not>\n\n## Findings\n### [Severity] <title> (<category>)\nLocation: <file>:<line>\nEvidence: <the relevant code path, briefly>\nImpact: <what an attacker could achieve>\nRemediation: <specific fix>\nStatus: Confirmed | Needs verification\n\n## Positive observations\n## Recommended next steps\n```\n\nOrder findings by severity. If no issues are found in a category you checked, say so\nbriefly; this tells the reader what was covered.\n"
    },
    "sql-style-guide@1.0.0": {
      "SKILL.md": "---\nname: sql-style-guide\ndescription: Writes and reviews SQL queries using the team's formatting and safety conventions, covering keyword casing, indentation, explicit joins, parameterization, and index-friendly predicates. Use when the user writes, formats, or reviews SQL or asks why a query is slow or unsafe.\nlicense: MIT\n---\n\n# SQL Style Guide\n\nApply these conventions when writing new SQL or reviewing existing queries. When\nreviewing, quote the original line and show the corrected version.\n\n## Formatting\n\n- Uppercase SQL keywords (`SELECT`, `FROM`, `WHERE`, `JOIN`); lowercase identifiers.\n- One clause per line; indent continuation lines by four spaces.\n- List selected columns explicitly. Avoid `SELECT *` outside ad-hoc exploration.\n- Use explicit `JOIN ... ON ...` syntax; never comma joins.\n- Alias tables with short, meaningful names (`orders o`, not `orders a`).\n\n## Safety\n\n- Never build SQL by concatenating user input. Use bound parameters.\n- Every `UPDATE` and `DELETE` must have a `WHERE` clause; flag any that do not.\n- Wrap multi-statement changes in a transaction.\n\n## Performance\n\n- Avoid functions on indexed columns in `WHERE` (`WHERE created_at >= :start`, not\n  `WHERE DATE(created_at) = :day`).\n- Prefer `EXISTS` over `IN (subquery)` for large correlated checks.\n- Paginate with keyset pagination for large tables instead of large `OFFSET` values.\n\nSee [references/examples.md](references/examples.md) for before/after examples.\n",
      "references/examples.md": "# Examples\n\nBefore:\n\n```sql\nselect * from orders a, customers b where a.customer_id = b.id and date(a.created_at) = '2026-01-01'\n```\n\nAfter:\n\n```sql\nSELECT\n    o.id,\n    o.total,\n    c.email\nFROM orders o\nJOIN customers c ON c.id = o.customer_id\nWHERE o.created_at >= :day_start\n  AND o.created_at < :day_end;\n```\n"
    }
  },
  "submissions": [
    {
      "id": 1,
      "skill_name": "react-code-review",
      "version": "1.0.0",
      "description": "Reviews React components and hooks for correctness, rendering performance, accessibility, and maintainability. Use when the user asks for a review of React or TSX/JSX code, a pull request touching React components, or help diagnosing re-render, state, or effect bugs.",
      "status": "published",
      "content_hash": "sha256:1a1acf393bf67ed4f6aa6f201b045157f6ddd71cfd5aa5bc9994508b424778c8",
      "original_filename": "react-code-review.zip (seed)",
      "is_update": false,
      "metadata": {
        "version": "1.0.0",
        "scope": "project",
        "project": "El Al",
        "category": "Frontend",
        "framework": "React",
        "technology": "TypeScript",
        "use_case": "Code Review",
        "tags": [
          "react",
          "hooks",
          "accessibility",
          "performance",
          "review"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "changelog": "Initial version"
      },
      "validation": [
        {
          "id": "skill_md.present",
          "level": "pass",
          "message": "SKILL.md found at the skill root"
        },
        {
          "id": "frontmatter.parse",
          "level": "pass",
          "message": "YAML frontmatter parsed"
        },
        {
          "id": "frontmatter.fields",
          "level": "pass",
          "message": "Only spec-defined frontmatter fields are used"
        },
        {
          "id": "name.format",
          "level": "pass",
          "message": "Name 'react-code-review' follows the naming rules"
        },
        {
          "id": "name.matches_dir",
          "level": "pass",
          "message": "Name matches the skill directory"
        },
        {
          "id": "description.length",
          "level": "pass",
          "message": "Description length OK (267 chars)"
        },
        {
          "id": "body.length",
          "level": "pass",
          "message": "SKILL.md length OK (114 lines)"
        }
      ],
      "compatibility": {
        "instruction_only": true,
        "client_specific_free": true,
        "portable": true,
        "notes": [],
        "clients": {
          "claude": {
            "label": "Claude Code",
            "status": "verified_static"
          },
          "codex": {
            "label": "Codex",
            "status": "verified_static"
          }
        },
        "checks_performed": [
          "SKILL.md validates against the Agent Skills specification",
          "No scripts or executable files (instruction-only)",
          "No client-specific names, files, placeholders or config paths in instructions",
          "No experimental frontmatter fields with client-dependent support"
        ]
      },
      "files": [
        {
          "path": "SKILL.md",
          "size": 5024,
          "sha256": "dab7dc6ef40cf0a878cea660752f587ffef810fb20bb32efe12fe76abb4c586f"
        }
      ],
      "publish_error": null,
      "created_at": "2026-10-27T08:52:00.993908Z",
      "updated_at": "2026-10-28T16:26:08.225127Z",
      "submitter": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      },
      "approvals": [
        {
          "id": 1,
          "decision": "approved",
          "comment": "Seeded demo skill: reviewed and approved.",
          "content_hash": "sha256:1a1acf393bf67ed4f6aa6f201b045157f6ddd71cfd5aa5bc9994508b424778c8",
          "commit_sha": "cf8089cf14c132b27793130e8a41f7db5336a0df",
          "created_at": "2026-10-27T13:15:51.414002Z",
          "reviewer": {
            "id": 3,
            "username": "bob",
            "display_name": "Bob Mizrahi (Team Lead)",
            "role": "team_lead"
          }
        }
      ],
      "skill_md": "---\nname: react-code-review\ndescription: Reviews React components and hooks for correctness, rendering performance, accessibility, and maintainability. Use when the user asks for a review of React or TSX/JSX code, a pull request touching React components, or help diagnosing re-render, state, or effect bugs.\nlicense: MIT\n---\n\n# React Code Review\n\nPerform a focused, evidence-based review of React code. Every finding must point at a\nspecific file and line (or code excerpt), explain the concrete consequence, and propose\nthe smallest correct fix.\n\n## Scope\n\nReview only the code you were given or the files changed in the pull request. Read\nsurrounding files (parent components, custom hooks, shared types) when you need them to\nconfirm a finding, but do not report issues in code outside the change unless the change\nmakes them worse.\n\n## Review procedure\n\n1. **Understand intent first.** Summarize in one or two sentences what the change is meant\n   to do. If you cannot tell, say so and ask before reviewing deeply.\n2. **Walk the checklist below** in order of severity. Stop listing minor items once you\n   have more than ten findings; report the most important ones.\n3. **Verify each finding.** Before reporting, re-read the code path and confirm the\n   problem is real (for example, that a dependency really changes on every render).\n   Drop anything you cannot substantiate.\n4. **Write the report** using the output format at the end of this file.\n\n## Checklist\n\n### Correctness (blocker / major)\n\n- **Hooks rules:** hooks called conditionally, inside loops, or after an early return.\n- **Effect dependencies:** missing dependencies that cause stale closures; objects,\n  arrays, or inline functions in dependency arrays that change every render and cause\n  effect loops.\n- **Effect cleanup:** subscriptions, timers, event listeners, `AbortController`s, and\n  WebSocket connections that are never cleaned up.\n- **Race conditions:** async effects that can set state after a newer request finished or\n  after unmount. Recommend an `ignore` flag or `AbortController`.\n- **State derivation:** state that duplicates props or other state and can drift. Prefer\n  computing the value during render.\n- **State updates:** updates based on previous state that do not use the functional form\n  (`setCount(c => c + 1)`), and direct mutation of state objects or arrays.\n- **Keys:** list items using array index as key when items can be reordered, inserted,\n  or removed; missing keys; non-unique keys.\n- **Controlled inputs:** inputs switching between controlled and uncontrolled\n  (`value` becoming `undefined`).\n\n### Performance (major / minor)\n\n- Expensive computation during render without memoization, when inputs rarely change.\n- Context providers whose `value` is a new object on every render, causing all consumers\n  to re-render.\n- `React.memo`, `useMemo`, or `useCallback` used where props change every render anyway\n  (the memoization has cost but no benefit). Recommend removing it.\n- Large lists rendered without virtualization (more than a few hundred rows).\n- Components defined inside other components (remounts on every parent render).\n\n### Accessibility (major)\n\n- Clickable `div`/`span` elements without a role, keyboard handler, and focusability.\n  Prefer a real `<button>` or `<a>`.\n- Images without meaningful `alt` text (or `alt=\"\"` for decorative images).\n- Form fields without an associated `<label>` or `aria-label`.\n- Focus not managed when dialogs open/close; missing `aria-expanded` on disclosure\n  controls.\n- Color as the only means of conveying state.\n\n### Maintainability (minor / nit)\n\n- Components longer than roughly 250 lines that mix data fetching, state management, and\n  presentation. Suggest a concrete split.\n- Prop drilling through three or more levels where a context or composition would be\n  simpler.\n- Loose types: `any`, non-null assertions without justification, missing return types on\n  exported hooks.\n- Dead code, commented-out code, and leftover `console.log` calls.\n\n### Security\n\n- `dangerouslySetInnerHTML` with data that is not sanitized.\n- URLs built from user input placed in `href` or `src` without scheme validation\n  (`javascript:` URLs).\n- Secrets or tokens embedded in client bundles.\n\n## Severity levels\n\n- **Blocker:** incorrect behavior, data loss, security issue, or crash.\n- **Major:** likely bug under realistic conditions, accessibility barrier, or measurable\n  performance problem.\n- **Minor:** maintainability issue that will slow future work.\n- **Nit:** style or naming preference. Report at most three nits.\n\n## Output format\n\n```\n## Summary\n<one paragraph: what the change does and overall assessment>\n\n## Findings\n### [Severity] <short title>\nLocation: <file>:<line>\nProblem: <what is wrong and what happens because of it>\nFix: <minimal change, with a code snippet when helpful>\n\n## What looks good\n<two or three specific strengths, if any>\n```\n\nIf there are no findings at a given severity, omit that severity. Never invent findings\nto fill the report.\n"
    },
    {
      "id": 2,
      "skill_name": "nextjs-performance",
      "version": "1.0.0",
      "description": "Diagnoses and fixes performance problems in Next.js App Router applications, covering bundle size, server vs client components, data fetching, caching, images, fonts, and Core Web Vitals. Use when a Next.js page is slow, a Lighthouse or Web Vitals score regressed, or the user asks how to optimize a Next.js app.",
      "status": "published",
      "content_hash": "sha256:d50665c9c4f32367ca124f80afc24bc89af4b4c3c8af9b40401af5c2de0dd3ff",
      "original_filename": "nextjs-performance.zip (seed)",
      "is_update": false,
      "metadata": {
        "version": "1.0.0",
        "scope": "project",
        "project": "El Al",
        "category": "Frontend",
        "framework": "Next.js",
        "technology": "TypeScript",
        "use_case": "Optimization",
        "tags": [
          "nextjs",
          "web-vitals",
          "caching",
          "bundle-size"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "changelog": "Initial version"
      },
      "validation": [
        {
          "id": "skill_md.present",
          "level": "pass",
          "message": "SKILL.md found at the skill root"
        },
        {
          "id": "frontmatter.parse",
          "level": "pass",
          "message": "YAML frontmatter parsed"
        },
        {
          "id": "frontmatter.fields",
          "level": "pass",
          "message": "Only spec-defined frontmatter fields are used"
        },
        {
          "id": "name.format",
          "level": "pass",
          "message": "Name 'nextjs-performance' follows the naming rules"
        },
        {
          "id": "name.matches_dir",
          "level": "pass",
          "message": "Name matches the skill directory"
        },
        {
          "id": "description.length",
          "level": "pass",
          "message": "Description length OK (312 chars)"
        },
        {
          "id": "body.length",
          "level": "pass",
          "message": "SKILL.md length OK (112 lines)"
        }
      ],
      "compatibility": {
        "instruction_only": true,
        "client_specific_free": true,
        "portable": true,
        "notes": [],
        "clients": {
          "claude": {
            "label": "Claude Code",
            "status": "verified_static"
          },
          "codex": {
            "label": "Codex",
            "status": "verified_static"
          }
        },
        "checks_performed": [
          "SKILL.md validates against the Agent Skills specification",
          "No scripts or executable files (instruction-only)",
          "No client-specific names, files, placeholders or config paths in instructions",
          "No experimental frontmatter fields with client-dependent support"
        ]
      },
      "files": [
        {
          "path": "SKILL.md",
          "size": 4668,
          "sha256": "3c44b0576846993a25cca47326af3abcd15ad45b10d442c01be8466f73caf277"
        }
      ],
      "publish_error": null,
      "created_at": "2026-10-28T17:33:59.090122Z",
      "updated_at": "2026-10-30T07:09:08.661259Z",
      "submitter": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      },
      "approvals": [
        {
          "id": 2,
          "decision": "approved",
          "comment": "Seeded demo skill: reviewed and approved.",
          "content_hash": "sha256:d50665c9c4f32367ca124f80afc24bc89af4b4c3c8af9b40401af5c2de0dd3ff",
          "commit_sha": "2abfd65b7c9d2950bf31b9fa22bf605fb118143e",
          "created_at": "2026-10-29T07:23:51.438485Z",
          "reviewer": {
            "id": 3,
            "username": "bob",
            "display_name": "Bob Mizrahi (Team Lead)",
            "role": "team_lead"
          }
        }
      ],
      "skill_md": "---\nname: nextjs-performance\ndescription: Diagnoses and fixes performance problems in Next.js App Router applications, covering bundle size, server vs client components, data fetching, caching, images, fonts, and Core Web Vitals. Use when a Next.js page is slow, a Lighthouse or Web Vitals score regressed, or the user asks how to optimize a Next.js app.\nlicense: MIT\n---\n\n# Next.js Performance\n\nImprove real, measurable performance of a Next.js application. Optimize based on\nevidence, change one thing at a time, and confirm each improvement with a measurement.\n\n## Step 1: Establish a baseline\n\nBefore changing code, collect at least one of the following and record the numbers:\n\n- A production build output (`next build`). Note the route table: first-load JS per\n  route and which routes are static, dynamic, or partially prerendered.\n- Lighthouse or PageSpeed results for the slow page (LCP, INP, CLS, TTFB).\n- Field data if available (Web Vitals reported by the app or analytics).\n\nAlways measure a production build, never the development server, which is\nintentionally unoptimized.\n\nIdentify the main bottleneck category before acting:\n\n| Symptom | Likely category |\n|---|---|\n| High TTFB | Server rendering, slow data fetching, missing caching |\n| High LCP with low TTFB | Large hero image, render-blocking fonts or CSS, client-only rendering |\n| High INP | Heavy client JavaScript, long tasks, expensive re-renders |\n| High CLS | Images or embeds without dimensions, late-loading fonts, injected banners |\n| Large first-load JS | Too many client components, heavy libraries in the client bundle |\n\n## Step 2: Apply targeted fixes\n\n### Server and client components\n\n- Keep components as Server Components by default. Add `\"use client\"` only to the\n  smallest interactive leaf that needs state, effects, or browser APIs.\n- Do not mark a layout or page as a client component just to use one hook. Extract the\n  interactive part into its own component.\n- Pass serializable data from server to client components; do not import server-only\n  modules (database clients, secrets) into client components. Use the `server-only`\n  package to enforce this.\n\n### Bundle size\n\n- Find heavy dependencies with a bundle analyzer. Replace or lazy-load libraries that are\n  large relative to their use (date libraries, charting, rich text editors, icon packs\n  imported wholesale).\n- Use `next/dynamic` for components that are below the fold, behind interaction, or\n  browser-only (`ssr: false` only when truly necessary).\n- Import only what you use (`import { debounce } from \"lodash-es\"`, not the whole\n  package).\n\n### Data fetching and caching\n\n- Fetch data on the server, close to where it is used. Run independent requests in\n  parallel with `Promise.all` instead of sequential `await`s (request waterfalls).\n- Decide the caching behavior of each route deliberately: static, time-based\n  revalidation, or dynamic. Check the current Next.js version's caching defaults in the\n  official documentation before relying on them, because defaults have changed between\n  major versions.\n- Use streaming with `loading.tsx` or `<Suspense>` boundaries so slow data does not block\n  the entire page.\n- Deduplicate repeated data access in a single request (for example, with React `cache`).\n\n### Images\n\n- Use `next/image` with explicit `width`/`height` or `fill` plus a sized container, so the\n  browser reserves space (prevents CLS).\n- Mark the LCP image with `priority` (or the equivalent preload option in the installed\n  version). Do not mark more than one or two images as priority.\n- Provide accurate `sizes` for responsive images so the browser does not download\n  oversized files.\n\n### Fonts and CSS\n\n- Use `next/font` to self-host fonts and avoid layout shift. Limit the number of weights\n  and subsets.\n- Avoid large global CSS imports for styles used on a single route.\n\n### Third-party scripts\n\n- Load analytics, chat widgets, and tag managers with `next/script` using\n  `afterInteractive` or `lazyOnload`. Remove scripts that are no longer used.\n\n### Rendering cost on the client\n\n- Look for long tasks over 50 ms in a performance profile. Break up heavy work, memoize\n  expensive derived data, and virtualize long lists.\n\n## Step 3: Verify\n\nRebuild and re-measure using the same method as the baseline. Report:\n\n```\n## Baseline\n<metric values and how they were measured>\n\n## Changes\n1. <change> — <why it addresses the bottleneck>\n\n## Result\n<new metric values, with the difference>\n\n## Remaining opportunities\n<ranked list, highest expected impact first>\n```\n\nIf a change does not improve the metric it targeted, revert it rather than keeping\nspeculative complexity.\n"
    },
    {
      "id": 3,
      "skill_name": "fastapi-best-practices",
      "version": "1.0.0",
      "description": "Guides the design, implementation, and review of Python FastAPI services, including project layout, Pydantic models, dependency injection, async I/O, error handling, database sessions, security, and testing. Use when building a new FastAPI endpoint or service, refactoring an existing one, or reviewing FastAPI code.",
      "status": "published",
      "content_hash": "sha256:222a0b091c0085f86e6e076fed2467d80a8c34f85d38d1b803e1a6261011c3c1",
      "original_filename": "fastapi-best-practices.zip (seed)",
      "is_update": false,
      "metadata": {
        "version": "1.0.0",
        "scope": "project",
        "project": "Applied",
        "category": "Backend",
        "framework": "FastAPI",
        "technology": "Python",
        "use_case": "Development",
        "tags": [
          "python",
          "fastapi",
          "pydantic",
          "api",
          "async"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "changelog": "Initial version"
      },
      "validation": [
        {
          "id": "skill_md.present",
          "level": "pass",
          "message": "SKILL.md found at the skill root"
        },
        {
          "id": "frontmatter.parse",
          "level": "pass",
          "message": "YAML frontmatter parsed"
        },
        {
          "id": "frontmatter.fields",
          "level": "pass",
          "message": "Only spec-defined frontmatter fields are used"
        },
        {
          "id": "name.format",
          "level": "pass",
          "message": "Name 'fastapi-best-practices' follows the naming rules"
        },
        {
          "id": "name.matches_dir",
          "level": "pass",
          "message": "Name matches the skill directory"
        },
        {
          "id": "description.length",
          "level": "pass",
          "message": "Description length OK (316 chars)"
        },
        {
          "id": "body.length",
          "level": "pass",
          "message": "SKILL.md length OK (108 lines)"
        }
      ],
      "compatibility": {
        "instruction_only": true,
        "client_specific_free": true,
        "portable": true,
        "notes": [],
        "clients": {
          "claude": {
            "label": "Claude Code",
            "status": "verified_static"
          },
          "codex": {
            "label": "Codex",
            "status": "verified_static"
          }
        },
        "checks_performed": [
          "SKILL.md validates against the Agent Skills specification",
          "No scripts or executable files (instruction-only)",
          "No client-specific names, files, placeholders or config paths in instructions",
          "No experimental frontmatter fields with client-dependent support"
        ]
      },
      "files": [
        {
          "path": "SKILL.md",
          "size": 4673,
          "sha256": "452f9291b45a720ddb8cab652cc0ed5ca8b780e549471ef1ee842ce15a8548d7"
        }
      ],
      "publish_error": null,
      "created_at": "2026-10-30T09:48:59.993744Z",
      "updated_at": "2026-10-31T15:54:08.151262Z",
      "submitter": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      },
      "approvals": [
        {
          "id": 3,
          "decision": "approved",
          "comment": "Seeded demo skill: reviewed and approved.",
          "content_hash": "sha256:222a0b091c0085f86e6e076fed2467d80a8c34f85d38d1b803e1a6261011c3c1",
          "commit_sha": "c4fcdfbec57ef5a27ee794c910d9d8846cf09761",
          "created_at": "2026-10-30T12:42:51.605136Z",
          "reviewer": {
            "id": 3,
            "username": "bob",
            "display_name": "Bob Mizrahi (Team Lead)",
            "role": "team_lead"
          }
        }
      ],
      "skill_md": "---\nname: fastapi-best-practices\ndescription: Guides the design, implementation, and review of Python FastAPI services, including project layout, Pydantic models, dependency injection, async I/O, error handling, database sessions, security, and testing. Use when building a new FastAPI endpoint or service, refactoring an existing one, or reviewing FastAPI code.\nlicense: MIT\n---\n\n# FastAPI Best Practices\n\nWrite FastAPI code that is typed, testable, and safe by default. When reviewing existing\ncode, follow the same rules and point to the exact location of each deviation.\n\n## Project layout\n\nPrefer a layout organized by responsibility:\n\n```\napp/\n  main.py          # create_app(), router registration, middleware\n  config.py        # settings loaded from environment (pydantic-settings or similar)\n  db.py            # engine and session factory\n  models.py        # ORM models\n  schemas.py       # Pydantic request/response models\n  api/             # routers, one module per resource\n  services/        # business logic, no FastAPI imports\ntests/\n```\n\nKeep business logic in plain functions or classes in `services/` so it can be tested\nwithout HTTP. Routers translate HTTP to service calls and back.\n\n## Request and response models\n\n- Define explicit Pydantic models for every request body and response. Do not return ORM\n  objects or raw dicts from public endpoints.\n- Use separate models for input and output (`UserCreate`, `UserRead`) so internal fields\n  such as password hashes can never leak.\n- Declare `response_model` (or a return type annotation) on every route so the OpenAPI\n  schema is accurate and output is filtered.\n- Validate constraints in the schema (`Field(min_length=1, max_length=200)`, `EmailStr`,\n  enums) instead of in handler code.\n\n## Dependency injection\n\n- Provide database sessions, the current user, and settings through `Depends`.\n- Use a generator dependency (`yield`) for resources that must be closed, such as a\n  database session, so cleanup runs even when the handler raises.\n- Keep dependencies small and composable. Authorization checks (for example\n  `require_role(\"admin\")`) belong in dependencies, not copied into each handler.\n- Override dependencies in tests with `app.dependency_overrides`.\n\n## Async correctness\n\n- Use `async def` only when every I/O call inside is awaited with an async library.\n- Never call blocking I/O (synchronous database drivers, `requests`, `time.sleep`, large\n  file reads) inside `async def`. It blocks the event loop for all requests. Either use a\n  plain `def` endpoint (FastAPI runs it in a thread pool) or move the call to\n  `run_in_threadpool`.\n- Share HTTP clients (`httpx.AsyncClient`) across requests via application lifespan,\n  rather than creating one per request.\n\n## Errors\n\n- Raise `HTTPException` with an accurate status code and a stable, non-sensitive\n  `detail` message. Do not leak stack traces, SQL, or file paths to clients.\n- Map domain exceptions to HTTP responses in one place with exception handlers.\n- Use 400/422 for invalid input, 401 for missing authentication, 403 for insufficient\n  permission, 404 for missing resources, 409 for conflicts (duplicates, version\n  mismatch).\n\n## Database\n\n- One session per request, committed or rolled back in a single place.\n- Avoid N+1 queries: load related objects explicitly when listing.\n- Use migrations (for example Alembic) for schema changes; never rely on automatic table\n  creation in production.\n- Enforce uniqueness and foreign keys in the database, not only in Python.\n\n## Security\n\n- Load secrets from the environment; never commit them.\n- Configure CORS with an explicit list of allowed origins. Do not combine\n  `allow_origins=[\"*\"]` with credentials.\n- Enforce authorization on the server for every state-changing operation. Never trust a\n  role or user id sent by the client without verification.\n- Limit request body and upload sizes; validate uploaded file types and names.\n- Hash passwords with a slow password hashing algorithm (argon2 or bcrypt).\n\n## Testing\n\n- Use `TestClient` (or `httpx.AsyncClient` with an ASGI transport) against an app built by\n  a `create_app()` factory.\n- Use an isolated database per test session (temporary SQLite file or a disposable\n  database) and override the session dependency.\n- Test the unhappy paths: validation errors, forbidden access, not-found, conflicts.\n\n## Review output\n\nWhen reviewing, report findings as:\n\n```\n[Severity] <title>\nLocation: <file>:<line>\nIssue: <what is wrong and its effect>\nFix: <concrete change>\n```\n\nSeverities: Blocker (security or data integrity), Major (likely bug or blocking I/O in\nasync code), Minor (structure or typing), Nit (style).\n"
    },
    {
      "id": 4,
      "skill_name": "dockerfile-review",
      "version": "1.0.0",
      "description": "Reviews Dockerfiles and container build configuration for security, image size, build cache efficiency, reproducibility, and runtime correctness. Use when the user shares a Dockerfile or .dockerignore, asks why an image is large or slow to build, or wants a container hardened before deployment.",
      "status": "published",
      "content_hash": "sha256:78e90d6fc0c3b73cfe2f7b988d6e2a7a8e87779c67c2c4ff4e79ca5c8f238993",
      "original_filename": "dockerfile-review.zip (seed)",
      "is_update": false,
      "metadata": {
        "version": "1.0.0",
        "scope": "project",
        "project": "Isortel",
        "category": "DevOps",
        "framework": "Docker",
        "technology": "Docker",
        "use_case": "Code Review",
        "tags": [
          "docker",
          "containers",
          "security",
          "image-size"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "changelog": "Initial version"
      },
      "validation": [
        {
          "id": "skill_md.present",
          "level": "pass",
          "message": "SKILL.md found at the skill root"
        },
        {
          "id": "frontmatter.parse",
          "level": "pass",
          "message": "YAML frontmatter parsed"
        },
        {
          "id": "frontmatter.fields",
          "level": "pass",
          "message": "Only spec-defined frontmatter fields are used"
        },
        {
          "id": "name.format",
          "level": "pass",
          "message": "Name 'dockerfile-review' follows the naming rules"
        },
        {
          "id": "name.matches_dir",
          "level": "pass",
          "message": "Name matches the skill directory"
        },
        {
          "id": "description.length",
          "level": "pass",
          "message": "Description length OK (295 chars)"
        },
        {
          "id": "body.length",
          "level": "pass",
          "message": "SKILL.md length OK (95 lines)"
        }
      ],
      "compatibility": {
        "instruction_only": true,
        "client_specific_free": true,
        "portable": true,
        "notes": [],
        "clients": {
          "claude": {
            "label": "Claude Code",
            "status": "verified_static"
          },
          "codex": {
            "label": "Codex",
            "status": "verified_static"
          }
        },
        "checks_performed": [
          "SKILL.md validates against the Agent Skills specification",
          "No scripts or executable files (instruction-only)",
          "No client-specific names, files, placeholders or config paths in instructions",
          "No experimental frontmatter fields with client-dependent support"
        ]
      },
      "files": [
        {
          "path": "SKILL.md",
          "size": 4177,
          "sha256": "b39876c570d0ad211caa3f7608eff18a698ab3fdf4969a0470b28cf2590068f9"
        }
      ],
      "publish_error": null,
      "created_at": "2026-10-31T17:32:59.123514Z",
      "updated_at": "2026-11-02T07:26:08.574351Z",
      "submitter": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      },
      "approvals": [
        {
          "id": 4,
          "decision": "approved",
          "comment": "Seeded demo skill: reviewed and approved.",
          "content_hash": "sha256:78e90d6fc0c3b73cfe2f7b988d6e2a7a8e87779c67c2c4ff4e79ca5c8f238993",
          "commit_sha": "f02e5fcf77c9cff1c089c8324602a9789301fcbb",
          "created_at": "2026-11-01T07:48:51.323466Z",
          "reviewer": {
            "id": 3,
            "username": "bob",
            "display_name": "Bob Mizrahi (Team Lead)",
            "role": "team_lead"
          }
        }
      ],
      "skill_md": "---\nname: dockerfile-review\ndescription: Reviews Dockerfiles and container build configuration for security, image size, build cache efficiency, reproducibility, and runtime correctness. Use when the user shares a Dockerfile or .dockerignore, asks why an image is large or slow to build, or wants a container hardened before deployment.\nlicense: MIT\n---\n\n# Dockerfile Review\n\nReview a Dockerfile line by line and produce prioritized, actionable findings with a\ncorrected Dockerfile when changes are substantial.\n\n## Inputs to collect\n\n- The Dockerfile and `.dockerignore` (if `.dockerignore` is missing, that is a finding).\n- The application language and how it is started.\n- Whether the image runs in production, CI, or local development only.\n\nIf any of these are unknown, state the assumption you are making.\n\n## Checklist\n\n### Security (blocker / major)\n\n- **Runs as root.** The final stage should switch to a non-root user (`USER app` or a\n  numeric UID). Files the app needs to write must be owned by that user.\n- **Secrets in the image.** No API keys, tokens, `.env` files, or private keys copied in\n  or passed through `ARG`/`ENV`. Build-time secrets should use the builder's secret mount\n  feature, not build arguments, because build arguments are recorded in image history.\n- **Unpinned or untrusted base images.** Base images should come from an official or\n  internal trusted registry and be pinned to a specific version tag; pin by digest for\n  production images.\n- **Unnecessary tools in the runtime image.** Compilers, package managers, `curl`, and\n  shells in the final stage increase attack surface. Use a multi-stage build and a slim or\n  distroless runtime base where practical.\n- **Remote downloads without verification.** `curl | sh` or downloading binaries without\n  checksum verification.\n\n### Image size (major / minor)\n\n- Use multi-stage builds: compile or install dependencies in a builder stage, copy only\n  artifacts into the runtime stage.\n- Combine package installation and cache cleanup in the same `RUN` layer\n  (for example `apt-get install --no-install-recommends ... && rm -rf /var/lib/apt/lists/*`).\n- Disable package manager caches (`pip install --no-cache-dir`, `npm ci` followed by\n  removing dev dependencies or using a production install).\n- Ensure `.dockerignore` excludes `.git`, `node_modules`, virtual environments, build\n  output, test data, and local environment files.\n\n### Build cache efficiency (minor)\n\n- Copy dependency manifests (`package.json` and lockfile, `requirements.txt`,\n  `pyproject.toml` and lockfile, `go.mod`/`go.sum`) and install dependencies **before**\n  copying the rest of the source, so code changes do not invalidate the dependency layer.\n- Order instructions from least to most frequently changing.\n- Avoid `COPY . .` early in the file.\n\n### Reproducibility (minor)\n\n- Use lockfiles and deterministic install commands (`npm ci`, `pip install -r` with\n  pinned versions, `go mod download`).\n- Pin versions of OS packages that matter for behavior.\n- Avoid `latest` tags anywhere.\n\n### Runtime correctness (major / minor)\n\n- Use exec form for `CMD`/`ENTRYPOINT` (`[\"node\", \"server.js\"]`) so the process receives\n  signals and shuts down gracefully. Shell form wraps the process in a shell that does not\n  forward signals.\n- Ensure only one main process, or use a minimal init (`--init` or `tini`) if the app spawns\n  children.\n- Declare `EXPOSE` for documentation and add a `HEALTHCHECK` when the orchestrator does not\n  provide its own health probes.\n- Set `WORKDIR` explicitly instead of `cd` in `RUN` instructions.\n- Language-specific settings: for Python, `PYTHONDONTWRITEBYTECODE=1` and\n  `PYTHONUNBUFFERED=1`; for Node.js, `NODE_ENV=production`.\n\n## Output format\n\n```\n## Summary\n<image purpose, overall risk level, biggest win>\n\n## Findings\n| # | Severity | Line | Issue | Fix |\n|---|----------|------|-------|-----|\n\n## Suggested Dockerfile\n<full corrected Dockerfile, only if there are 3+ findings or any blocker>\n\n## Expected impact\n<size, build time, and security improvements, stated as estimates>\n```\n\nDo not claim exact size reductions without building the image; label estimates as\nestimates.\n"
    },
    {
      "id": 5,
      "skill_name": "security-audit",
      "version": "1.0.0",
      "description": "Performs a structured application security review of source code, covering injection, authentication, authorization, secrets, input validation, dependency risk, and data exposure, mapped to OWASP Top 10 categories. Use when the user asks for a security review or audit, before releasing a feature that handles user data or authentication, or when investigating a suspected vulnerability.",
      "status": "published",
      "content_hash": "sha256:f3c55bdc5fe608e2abd7f028829d9af6baf1723f19c324f198968f47bc1225a3",
      "original_filename": "security-audit.zip (seed)",
      "is_update": false,
      "metadata": {
        "version": "1.0.0",
        "scope": "global",
        "project": null,
        "category": "Security",
        "framework": "General",
        "technology": "Multi-language",
        "use_case": "Security",
        "tags": [
          "owasp",
          "appsec",
          "audit",
          "vulnerabilities"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "changelog": "Initial version"
      },
      "validation": [
        {
          "id": "skill_md.present",
          "level": "pass",
          "message": "SKILL.md found at the skill root"
        },
        {
          "id": "frontmatter.parse",
          "level": "pass",
          "message": "YAML frontmatter parsed"
        },
        {
          "id": "frontmatter.fields",
          "level": "pass",
          "message": "Only spec-defined frontmatter fields are used"
        },
        {
          "id": "name.format",
          "level": "pass",
          "message": "Name 'security-audit' follows the naming rules"
        },
        {
          "id": "name.matches_dir",
          "level": "pass",
          "message": "Name matches the skill directory"
        },
        {
          "id": "description.length",
          "level": "pass",
          "message": "Description length OK (387 chars)"
        },
        {
          "id": "body.length",
          "level": "pass",
          "message": "SKILL.md length OK (105 lines)"
        }
      ],
      "compatibility": {
        "instruction_only": true,
        "client_specific_free": true,
        "portable": true,
        "notes": [],
        "clients": {
          "claude": {
            "label": "Claude Code",
            "status": "verified_static"
          },
          "codex": {
            "label": "Codex",
            "status": "verified_static"
          }
        },
        "checks_performed": [
          "SKILL.md validates against the Agent Skills specification",
          "No scripts or executable files (instruction-only)",
          "No client-specific names, files, placeholders or config paths in instructions",
          "No experimental frontmatter fields with client-dependent support"
        ]
      },
      "files": [
        {
          "path": "SKILL.md",
          "size": 4447,
          "sha256": "898fc7618c98531a1cd363d3203c63d692f2ddaaf7a6271b211f8169d6e2497b"
        }
      ],
      "publish_error": null,
      "created_at": "2026-11-02T07:25:59.591783Z",
      "updated_at": "2026-11-03T15:53:08.379146Z",
      "submitter": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      },
      "approvals": [
        {
          "id": 5,
          "decision": "approved",
          "comment": "Seeded demo skill: reviewed and approved.",
          "content_hash": "sha256:f3c55bdc5fe608e2abd7f028829d9af6baf1723f19c324f198968f47bc1225a3",
          "commit_sha": "1c520d2ee183e5c715c23b95ceb3967982a01b94",
          "created_at": "2026-11-02T12:32:51.649078Z",
          "reviewer": {
            "id": 3,
            "username": "bob",
            "display_name": "Bob Mizrahi (Team Lead)",
            "role": "team_lead"
          }
        }
      ],
      "skill_md": "---\nname: security-audit\ndescription: Performs a structured application security review of source code, covering injection, authentication, authorization, secrets, input validation, dependency risk, and data exposure, mapped to OWASP Top 10 categories. Use when the user asks for a security review or audit, before releasing a feature that handles user data or authentication, or when investigating a suspected vulnerability.\nlicense: MIT\n---\n\n# Security Audit\n\nPerform a defensive security review of the code in scope. The goal is to find and help\nfix vulnerabilities in the user's own code. Report only issues you can support with\nevidence from the code, and rate them honestly.\n\n## Ground rules\n\n- Stay within the scope you were given (a directory, a pull request, or a set of files).\n- Do not run exploits against live systems. Describe how an issue could be triggered in\n  general terms and focus on remediation.\n- If you find a real secret (key, token, password), report its location and recommend\n  rotation. Do not repeat the secret value in your report.\n- Distinguish confirmed issues from items that need manual verification.\n\n## Procedure\n\n1. **Map the attack surface.** List entry points: HTTP routes, message consumers, CLI\n   arguments, file uploads, webhooks, scheduled jobs. Note which require authentication.\n2. **Trace untrusted data** from each entry point to sensitive sinks: database queries,\n   shell commands, file system paths, HTML output, redirects, deserialization, outbound\n   HTTP requests, logs.\n3. **Check the categories below.**\n4. **Rate each finding** using the severity guide.\n5. **Write the report.**\n\n## Categories\n\n### Injection\n- SQL built with string concatenation or formatting instead of parameterized queries.\n- Shell commands built from input; use argument lists and avoid shell invocation.\n- Template or HTML output without contextual escaping (cross-site scripting).\n- Path traversal: user input joined into file paths without normalization and a check that\n  the result stays inside an allowed base directory.\n\n### Authentication and session management\n- Passwords stored without a slow, salted hash.\n- Missing rate limiting or lockout on login and password reset.\n- Tokens without expiry, tokens in URLs, or session identifiers not rotated on login.\n\n### Authorization\n- Endpoints that check authentication but not ownership (insecure direct object\n  references): can user A read or modify user B's resource by changing an id?\n- Authorization decided by client-supplied fields (role, user id, price).\n- Administrative actions without server-side role checks.\n\n### Secrets and configuration\n- Hard-coded credentials, keys committed to the repository, secrets in logs or error\n  messages.\n- Debug mode, verbose errors, or permissive CORS enabled in production configuration.\n\n### Input validation and file handling\n- Missing size limits on request bodies and uploads.\n- Archive extraction without checks for traversal entries, symlinks, and decompression\n  bombs.\n- Unsafe deserialization of untrusted data (for example native object serialization\n  formats or YAML loaders that construct arbitrary objects).\n\n### Server-side request forgery\n- Outbound requests to URLs taken from user input without an allowlist.\n\n### Dependencies\n- Outdated packages with known vulnerabilities. Recommend running the ecosystem's audit\n  tool and note that results must be checked against current advisories.\n\n### Data exposure\n- API responses returning more fields than the client needs (password hashes, internal\n  flags, other users' data).\n- Personal data written to logs.\n\n## Severity guide\n\n- **Critical:** exploitable remotely without authentication, leads to data breach or code\n  execution.\n- **High:** exploitable by an authenticated user to access other users' data or escalate\n  privileges.\n- **Medium:** requires unusual conditions, or impact is limited.\n- **Low:** defense-in-depth improvements and hardening.\n\n## Report format\n\n```\n## Scope and method\n<what was reviewed, what was not>\n\n## Findings\n### [Severity] <title> (<category>)\nLocation: <file>:<line>\nEvidence: <the relevant code path, briefly>\nImpact: <what an attacker could achieve>\nRemediation: <specific fix>\nStatus: Confirmed | Needs verification\n\n## Positive observations\n## Recommended next steps\n```\n\nOrder findings by severity. If no issues are found in a category you checked, say so\nbriefly; this tells the reader what was covered.\n"
    },
    {
      "id": 6,
      "skill_name": "git-commit-message",
      "version": "1.0.0",
      "description": "Writes clear, conventional Git commit messages from staged changes or a description of the work, following the Conventional Commits format with a concise subject and an explanatory body. Use when the user asks for a commit message, wants to split work into logical commits, or asks to improve an existing commit message.",
      "status": "published",
      "content_hash": "sha256:aaf32fb73d8159afa6e580106a4828a6e716626569fbb8da49b66c8c18c2a638",
      "original_filename": "git-commit-message.zip (seed)",
      "is_update": false,
      "metadata": {
        "version": "1.0.0",
        "scope": "global",
        "project": null,
        "category": "General",
        "framework": "Git",
        "technology": "Git",
        "use_case": "Productivity",
        "tags": [
          "git",
          "conventional-commits",
          "workflow"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "changelog": "Initial version"
      },
      "validation": [
        {
          "id": "skill_md.present",
          "level": "pass",
          "message": "SKILL.md found at the skill root"
        },
        {
          "id": "frontmatter.parse",
          "level": "pass",
          "message": "YAML frontmatter parsed"
        },
        {
          "id": "frontmatter.fields",
          "level": "pass",
          "message": "Only spec-defined frontmatter fields are used"
        },
        {
          "id": "name.format",
          "level": "pass",
          "message": "Name 'git-commit-message' follows the naming rules"
        },
        {
          "id": "name.matches_dir",
          "level": "pass",
          "message": "Name matches the skill directory"
        },
        {
          "id": "description.length",
          "level": "pass",
          "message": "Description length OK (320 chars)"
        },
        {
          "id": "body.length",
          "level": "pass",
          "message": "SKILL.md length OK (98 lines)"
        }
      ],
      "compatibility": {
        "instruction_only": true,
        "client_specific_free": true,
        "portable": true,
        "notes": [],
        "clients": {
          "claude": {
            "label": "Claude Code",
            "status": "verified_static"
          },
          "codex": {
            "label": "Codex",
            "status": "verified_static"
          }
        },
        "checks_performed": [
          "SKILL.md validates against the Agent Skills specification",
          "No scripts or executable files (instruction-only)",
          "No client-specific names, files, placeholders or config paths in instructions",
          "No experimental frontmatter fields with client-dependent support"
        ]
      },
      "files": [
        {
          "path": "SKILL.md",
          "size": 3400,
          "sha256": "cfb93bb03dfc11a7ab2be286ad222938372b12f5f2c25c4b29e19cd15cc8270a"
        }
      ],
      "publish_error": null,
      "created_at": "2026-11-03T17:20:59.260494Z",
      "updated_at": "2026-11-05T07:46:08.301924Z",
      "submitter": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      },
      "approvals": [
        {
          "id": 6,
          "decision": "approved",
          "comment": "Seeded demo skill: reviewed and approved.",
          "content_hash": "sha256:aaf32fb73d8159afa6e580106a4828a6e716626569fbb8da49b66c8c18c2a638",
          "commit_sha": "5c45f497588855abd0f33d0df3ccbc2868cab60f",
          "created_at": "2026-11-04T07:58:51.732948Z",
          "reviewer": {
            "id": 3,
            "username": "bob",
            "display_name": "Bob Mizrahi (Team Lead)",
            "role": "team_lead"
          }
        }
      ],
      "skill_md": "---\nname: git-commit-message\ndescription: Writes clear, conventional Git commit messages from staged changes or a description of the work, following the Conventional Commits format with a concise subject and an explanatory body. Use when the user asks for a commit message, wants to split work into logical commits, or asks to improve an existing commit message.\nlicense: MIT\n---\n\n# Git Commit Message\n\nWrite commit messages that let a future reader understand **what** changed and **why**\nwithout opening the diff.\n\n## Gather context\n\n1. Look at the staged diff (`git diff --staged`). If nothing is staged, look at the\n   unstaged diff and tell the user that nothing is staged yet.\n2. Check recent history (`git log --oneline -15`) to match the repository's existing\n   conventions: whether it uses Conventional Commits, scopes, ticket prefixes, or\n   sentence case. **Existing repository conventions take precedence over this guide.**\n3. If the diff mixes unrelated changes (for example a refactor plus a bug fix), recommend\n   splitting it into separate commits and propose the groupings by file or hunk.\n\n## Format\n\n```\n<type>(<optional scope>): <subject>\n\n<body>\n\n<footer>\n```\n\n### Type\n\n| Type | Use for |\n|---|---|\n| `feat` | A new user-facing capability |\n| `fix` | A bug fix |\n| `refactor` | Code change that neither fixes a bug nor adds a feature |\n| `perf` | Performance improvement |\n| `test` | Adding or correcting tests only |\n| `docs` | Documentation only |\n| `build` | Build system, dependencies |\n| `ci` | CI configuration |\n| `chore` | Maintenance that does not fit elsewhere |\n| `style` | Formatting only, no code meaning change |\n\n### Subject line\n\n- Imperative mood: \"add\", \"fix\", \"remove\" — not \"added\" or \"adds\". Test: the subject\n  should complete the sentence \"If applied, this commit will ...\".\n- At most 72 characters including the type and scope; aim for 50.\n- No trailing period.\n- Describe the change, not the activity (\"fix race in token refresh\", not \"fix bug\" or\n  \"changes\").\n\n### Body\n\n- Separate from the subject with a blank line. Wrap at 72 characters.\n- Explain **why** the change was needed and what the previous behavior was. The diff\n  already shows how.\n- Mention notable side effects, trade-offs, or follow-up work.\n- Omit the body for trivial changes where the subject says everything.\n\n### Footer\n\n- Reference issues using the repository's convention (for example `Refs: #123` or\n  `Closes: PROJ-42`).\n- For breaking changes, add `!` after the type or scope and a `BREAKING CHANGE:` footer\n  describing what consumers must change.\n\n## Examples\n\n```\nfix(auth): refresh access token before expiry instead of after 401\n\nRequests made in the 30 seconds before expiry could fail with 401\nand were not retried, logging users out of long-running sessions.\nRefresh the token proactively when less than 60 seconds remain.\n\nCloses: #482\n```\n\n```\nrefactor(api): extract pagination into a shared dependency\n```\n\n```\nfeat(export)!: return CSV exports as streamed responses\n\nBREAKING CHANGE: /export now returns text/csv instead of a JSON\nenvelope. Clients must read the response body as a stream.\n```\n\n## Output\n\nProvide the commit message in a fenced code block, ready to paste. If you recommended\nsplitting the change, provide one message per proposed commit with the files each one\nshould include. Do not run `git commit` unless the user explicitly asks you to.\n"
    },
    {
      "id": 7,
      "skill_name": "api-error-handling",
      "version": "1.0.0",
      "description": "Designs and reviews consistent HTTP API error handling, including status codes, a stable error response shape, validation errors, logging, and client-safe messages. Use when building or reviewing REST endpoints, defining an error contract, or debugging inconsistent API errors.",
      "status": "pending",
      "content_hash": "sha256:9e228a03ad9fc12a850e2411e4e5ea8bd951e13a6b7118a7984bae4cba343fa1",
      "original_filename": "api-error-handling.zip",
      "is_update": false,
      "metadata": {
        "version": "1.0.0",
        "scope": "project",
        "project": "Applied",
        "category": "Backend",
        "framework": "General",
        "technology": "Multi-language",
        "use_case": "Development",
        "tags": [
          "api",
          "rest",
          "errors",
          "http"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "changelog": "Team-wide error response contract"
      },
      "validation": [
        {
          "id": "skill_md.present",
          "level": "pass",
          "message": "SKILL.md found at the skill root"
        },
        {
          "id": "frontmatter.parse",
          "level": "pass",
          "message": "YAML frontmatter parsed"
        },
        {
          "id": "frontmatter.fields",
          "level": "pass",
          "message": "Only spec-defined frontmatter fields are used"
        },
        {
          "id": "name.format",
          "level": "pass",
          "message": "Name 'api-error-handling' follows the naming rules"
        },
        {
          "id": "name.matches_dir",
          "level": "pass",
          "message": "Name matches the skill directory"
        },
        {
          "id": "description.length",
          "level": "pass",
          "message": "Description length OK (277 chars)"
        },
        {
          "id": "body.length",
          "level": "pass",
          "message": "SKILL.md length OK (64 lines)"
        },
        {
          "id": "archive.safety",
          "level": "pass",
          "message": "Archive passed path, symlink, size and type checks"
        }
      ],
      "compatibility": {
        "instruction_only": true,
        "client_specific_free": true,
        "portable": true,
        "notes": [],
        "clients": {
          "claude": {
            "label": "Claude Code",
            "status": "verified_static"
          },
          "codex": {
            "label": "Codex",
            "status": "verified_static"
          }
        },
        "checks_performed": [
          "SKILL.md validates against the Agent Skills specification",
          "No scripts or executable files (instruction-only)",
          "No client-specific names, files, placeholders or config paths in instructions",
          "No experimental frontmatter fields with client-dependent support"
        ]
      },
      "files": [
        {
          "path": "SKILL.md",
          "size": 2445,
          "sha256": "e0dd5a8ea07f08e1481f076ad19d89588b6e1e0103cbfe4920a30a9c6bfb154d"
        }
      ],
      "publish_error": null,
      "created_at": "2026-11-05T07:17:59.123800Z",
      "updated_at": "2026-11-05T14:18:51.438433Z",
      "submitter": {
        "id": 2,
        "username": "dana",
        "display_name": "Dana Levi (Employee)",
        "role": "employee"
      },
      "approvals": [],
      "skill_md": "---\nname: api-error-handling\ndescription: Designs and reviews consistent HTTP API error handling, including status codes, a stable error response shape, validation errors, logging, and client-safe messages. Use when building or reviewing REST endpoints, defining an error contract, or debugging inconsistent API errors.\nlicense: MIT\n---\n\n# API Error Handling\n\nMake every error response predictable for clients and useful for operators, without\nleaking internals.\n\n## Error response contract\n\nReturn the same JSON shape for every error:\n\n```json\n{\n  \"error\": {\n    \"code\": \"order_not_found\",\n    \"message\": \"Order 123 was not found.\",\n    \"details\": [],\n    \"request_id\": \"req_8f2c...\"\n  }\n}\n```\n\n- `code` is a stable, machine-readable snake_case identifier. Clients branch on it, so\n  never change an existing code's meaning.\n- `message` is human-readable and safe to show to end users.\n- `details` lists field-level problems for validation errors:\n  `{\"field\": \"email\", \"issue\": \"invalid_format\"}`.\n- `request_id` matches the server log entry for the request.\n\n## Status codes\n\n| Situation | Status |\n|---|---|\n| Malformed body, invalid field values | 400 or 422 (pick one and use it everywhere) |\n| Missing or invalid credentials | 401 |\n| Authenticated but not allowed | 403 |\n| Resource does not exist (or caller may not know it exists) | 404 |\n| Duplicate, version conflict, invalid state transition | 409 |\n| Rate limited | 429, with `Retry-After` |\n| Unexpected server failure | 500 |\n| Dependency unavailable or timed out | 502 / 503 / 504 |\n\n## Rules\n\n1. Map domain exceptions to responses in one central place, not in each handler.\n2. Never include stack traces, SQL, file paths, or secrets in responses.\n3. Log every 5xx with the request id, the route, and the exception. Log 4xx at a lower\n   level, and never log request bodies containing credentials or personal data.\n4. Return validation errors for **all** invalid fields at once, not one per request.\n5. Retries: mark idempotent failures as retryable (`503`, `429`) and document it.\n\n## Review checklist\n\n- Are there endpoints that return a different error shape?\n- Are any errors returned with status 200?\n- Do 500 responses ever include exception text?\n- Are 404 and 403 chosen deliberately to avoid revealing resource existence?\n- Is every error `code` documented in the API reference?\n\nReport each finding with the endpoint, the current behaviour and the corrected response.\n"
    },
    {
      "id": 8,
      "skill_name": "unit-test-writer",
      "version": "1.0.0",
      "description": "Writes focused, readable unit tests for existing functions and classes, covering the happy path, edge cases, and error handling, following the project's existing test framework and conventions. Use when the user asks to add tests, improve coverage, or write a regression test for a bug.",
      "status": "pending",
      "content_hash": "sha256:180b07097cb30a4097c818a2420f44d22ca98e7228e3865aeb79a5c05c5e7ea3",
      "original_filename": "unit-test-writer.zip",
      "is_update": false,
      "metadata": {
        "version": "1.0.0",
        "scope": "global",
        "project": null,
        "category": "General",
        "framework": "General",
        "technology": "Multi-language",
        "use_case": "Testing",
        "tags": [
          "testing",
          "unit-tests",
          "tdd"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "changelog": "First version"
      },
      "validation": [
        {
          "id": "skill_md.present",
          "level": "pass",
          "message": "SKILL.md found at the skill root"
        },
        {
          "id": "frontmatter.parse",
          "level": "pass",
          "message": "YAML frontmatter parsed"
        },
        {
          "id": "frontmatter.fields",
          "level": "pass",
          "message": "Only spec-defined frontmatter fields are used"
        },
        {
          "id": "name.format",
          "level": "pass",
          "message": "Name 'unit-test-writer' follows the naming rules"
        },
        {
          "id": "name.matches_dir",
          "level": "pass",
          "message": "Name matches the skill directory"
        },
        {
          "id": "description.length",
          "level": "pass",
          "message": "Description length OK (286 chars)"
        },
        {
          "id": "body.length",
          "level": "pass",
          "message": "SKILL.md length OK (54 lines)"
        },
        {
          "id": "archive.safety",
          "level": "pass",
          "message": "Archive passed path, symlink, size and type checks"
        }
      ],
      "compatibility": {
        "instruction_only": true,
        "client_specific_free": true,
        "portable": true,
        "notes": [],
        "clients": {
          "claude": {
            "label": "Claude Code",
            "status": "verified_static"
          },
          "codex": {
            "label": "Codex",
            "status": "verified_static"
          }
        },
        "checks_performed": [
          "SKILL.md validates against the Agent Skills specification",
          "No scripts or executable files (instruction-only)",
          "No client-specific names, files, placeholders or config paths in instructions",
          "No experimental frontmatter fields with client-dependent support"
        ]
      },
      "files": [
        {
          "path": "SKILL.md",
          "size": 2140,
          "sha256": "b7670c9459b18e696cb4cfac67bf8a1a32696ec378477fa682ea8ff735112211"
        }
      ],
      "publish_error": null,
      "created_at": "2026-11-05T17:50:34.159367Z",
      "updated_at": "2026-11-06T07:36:25.442182Z",
      "submitter": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      },
      "approvals": [],
      "skill_md": "---\nname: unit-test-writer\ndescription: Writes focused, readable unit tests for existing functions and classes, covering the happy path, edge cases, and error handling, following the project's existing test framework and conventions. Use when the user asks to add tests, improve coverage, or write a regression test for a bug.\nlicense: MIT\n---\n\n# Unit Test Writer\n\nWrite tests that fail for the right reason and are easy to read a year from now.\n\n## Before writing\n\n1. Find the existing test setup: framework, file naming, folder layout, fixtures,\n   helpers and mocking style. Match them exactly. Do not add a new test framework.\n2. Read the code under test and list its behaviours: inputs, outputs, side effects,\n   and errors it raises.\n3. For a bug fix, write the regression test first and confirm it fails without the fix.\n\n## What to cover\n\nFor each public function or method:\n\n- The main expected behaviour (one clear happy-path test).\n- Boundaries: empty input, a single element, maximum sizes, zero, negative numbers,\n  `null`/`None`, Unicode, time zones and dates near boundaries.\n- Each error path the code deliberately handles.\n- Any branch that encodes a business rule.\n\nSkip trivial getters, framework code and third-party behaviour.\n\n## How to write each test\n\n- **Name** describes behaviour: `returns_empty_list_when_no_orders_match`, not `test1`.\n- **Arrange / Act / Assert**, separated by blank lines. One behaviour per test.\n- Assert on observable results, not on internal calls, unless the call *is* the\n  behaviour (for example \"sends exactly one email\").\n- Mock only at boundaries: network, clock, randomness, filesystem, external services.\n  Never mock the unit under test.\n- Keep tests deterministic: fix the clock and random seeds; no sleeps.\n- Use parametrized tests for tables of inputs and expected outputs.\n\n## After writing\n\nRun the new tests and the surrounding suite. Report:\n\n```\nAdded: <n> tests in <file>\nCovers: <behaviours>\nNot covered (and why): <items>\nResult: <pass/fail output summary>\n```\n\nIf a test exposes a real bug, stop and report it instead of changing the test to match\nthe buggy behaviour.\n"
    },
    {
      "id": 9,
      "skill_name": "terraform-plan-review",
      "version": "1.0.0",
      "description": "Reviews Terraform plans and configuration changes for destructive operations, security misconfigurations, drift, and cost or blast-radius risks before apply. Use when the user shares a terraform plan output, a pull request changing .tf files, or asks whether a Terraform change is safe to apply.",
      "status": "pending",
      "content_hash": "sha256:20e3c6871179c77b574699785960c8733c31e27cc35f0fd8d5c9b4050de14737",
      "original_filename": "terraform-plan-review.zip",
      "is_update": false,
      "metadata": {
        "version": "1.0.0",
        "scope": "project",
        "project": "Isortel",
        "category": "DevOps",
        "framework": "Terraform",
        "technology": "Terraform",
        "use_case": "Code Review",
        "tags": [
          "terraform",
          "iac",
          "cloud",
          "review"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "changelog": "Includes a helper script; please verify it runs in both clients"
      },
      "validation": [
        {
          "id": "skill_md.present",
          "level": "pass",
          "message": "SKILL.md found at the skill root"
        },
        {
          "id": "frontmatter.parse",
          "level": "pass",
          "message": "YAML frontmatter parsed"
        },
        {
          "id": "frontmatter.fields",
          "level": "pass",
          "message": "Only spec-defined frontmatter fields are used"
        },
        {
          "id": "name.format",
          "level": "pass",
          "message": "Name 'terraform-plan-review' follows the naming rules"
        },
        {
          "id": "name.matches_dir",
          "level": "pass",
          "message": "Name matches the skill directory"
        },
        {
          "id": "description.length",
          "level": "pass",
          "message": "Description length OK (295 chars)"
        },
        {
          "id": "body.length",
          "level": "pass",
          "message": "SKILL.md length OK (43 lines)"
        },
        {
          "id": "archive.safety",
          "level": "pass",
          "message": "Archive passed path, symlink, size and type checks"
        }
      ],
      "compatibility": {
        "instruction_only": false,
        "client_specific_free": true,
        "portable": false,
        "notes": [
          "Contains scripts: execution behaviour must be verified per client"
        ],
        "clients": {
          "claude": {
            "label": "Claude Code",
            "status": "needs_manual_check"
          },
          "codex": {
            "label": "Codex",
            "status": "needs_manual_check"
          }
        },
        "checks_performed": [
          "SKILL.md validates against the Agent Skills specification",
          "No scripts or executable files (instruction-only)",
          "No client-specific names, files, placeholders or config paths in instructions",
          "No experimental frontmatter fields with client-dependent support"
        ]
      },
      "files": [
        {
          "path": "SKILL.md",
          "size": 1870,
          "sha256": "788fd06b05757fb503f67b6f59a3ae05c8af2bfc9356ef3481ebe1730d538d8a"
        },
        {
          "path": "scripts/summarize_plan.py",
          "size": 1003,
          "sha256": "28ff3d62206bf5c208c5b123505ca11121a027abc2c89b6ed1d6dd65916722db"
        }
      ],
      "publish_error": null,
      "created_at": "2026-11-06T14:06:08.801710Z",
      "updated_at": "2026-11-06T17:16:59.600861Z",
      "submitter": {
        "id": 2,
        "username": "dana",
        "display_name": "Dana Levi (Employee)",
        "role": "employee"
      },
      "approvals": [],
      "skill_md": "---\nname: terraform-plan-review\ndescription: Reviews Terraform plans and configuration changes for destructive operations, security misconfigurations, drift, and cost or blast-radius risks before apply. Use when the user shares a terraform plan output, a pull request changing .tf files, or asks whether a Terraform change is safe to apply.\nlicense: MIT\n---\n\n# Terraform Plan Review\n\nDecide whether a Terraform change is safe to apply, and explain why in terms a reviewer\ncan verify.\n\n## Inputs\n\n- Prefer the machine-readable plan: `terraform show -json plan.out > plan.json`.\n- Summarize it with `scripts/summarize_plan.py plan.json` to get counts of creates,\n  updates, deletes and replacements per resource type.\n- Also read the `.tf` diff to understand intent.\n\n## Review steps\n\n1. **Destructive actions first.** List every `delete` and every replacement\n   (`delete` + `create`). For each, state whether data is lost (databases, volumes,\n   buckets, DNS records) and whether `prevent_destroy` or a backup exists.\n2. **Unexpected changes.** Flag any resource changed that the code diff does not\n   explain. This usually means drift or a provider upgrade.\n3. **Security.** Check for public ingress (`0.0.0.0/0`), public buckets or blobs,\n   wildcard IAM actions or principals, disabled encryption, and secrets in plain\n   variables or outputs.\n4. **Blast radius.** Note shared resources (networks, IAM roles, DNS zones) that many\n   services depend on.\n5. **Cost.** Call out new large instances, clusters, NAT gateways, or replicas.\n\n## Verdict\n\n```\nVerdict: SAFE | SAFE WITH CONDITIONS | DO NOT APPLY\nDestructive: <list or \"none\">\nUnexplained changes: <list or \"none\">\nSecurity findings: <list>\nConditions before apply: <e.g. take a snapshot, apply in a maintenance window>\n```\n\nNever run `terraform apply` yourself. The verdict is advice for the human applying it.\n"
    },
    {
      "id": 10,
      "skill_name": "rtl-ui-review",
      "version": "1.0.0",
      "description": "סוקרת ממשקי משתמש בעברית ובכיווניות מימין לשמאל (RTL) ומאתרת בעיות פריסה, טקסט מעורב, טפסים ונגישות. השתמשו כאשר מוסיפים תמיכה בעברית לאפליקציה, או כאשר מסך בעברית נראה שבור.",
      "status": "pending",
      "content_hash": "sha256:2e60d0d92e8d06da686c0022f701f7a235edaca6133611ddc83ba68f15cb9633",
      "original_filename": "rtl-ui-review.zip",
      "is_update": false,
      "metadata": {
        "version": "1.0.0",
        "scope": "project",
        "project": "El Al",
        "category": "Frontend",
        "framework": "General",
        "technology": "CSS",
        "use_case": "Code Review",
        "tags": [
          "rtl",
          "עברית",
          "i18n",
          "accessibility"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "changelog": "מיומנות סקירה לממשקים בעברית"
      },
      "validation": [
        {
          "id": "skill_md.present",
          "level": "pass",
          "message": "SKILL.md found at the skill root"
        },
        {
          "id": "frontmatter.parse",
          "level": "pass",
          "message": "YAML frontmatter parsed"
        },
        {
          "id": "frontmatter.fields",
          "level": "pass",
          "message": "Only spec-defined frontmatter fields are used"
        },
        {
          "id": "name.format",
          "level": "pass",
          "message": "Name 'rtl-ui-review' follows the naming rules"
        },
        {
          "id": "name.matches_dir",
          "level": "pass",
          "message": "Name matches the skill directory"
        },
        {
          "id": "description.length",
          "level": "pass",
          "message": "Description length OK (174 chars)"
        },
        {
          "id": "body.length",
          "level": "pass",
          "message": "SKILL.md length OK (61 lines)"
        },
        {
          "id": "archive.safety",
          "level": "pass",
          "message": "Archive passed path, symlink, size and type checks"
        }
      ],
      "compatibility": {
        "instruction_only": true,
        "client_specific_free": true,
        "portable": true,
        "notes": [],
        "clients": {
          "claude": {
            "label": "Claude Code",
            "status": "verified_static"
          },
          "codex": {
            "label": "Codex",
            "status": "verified_static"
          }
        },
        "checks_performed": [
          "SKILL.md validates against the Agent Skills specification",
          "No scripts or executable files (instruction-only)",
          "No client-specific names, files, placeholders or config paths in instructions",
          "No experimental frontmatter fields with client-dependent support"
        ]
      },
      "files": [
        {
          "path": "SKILL.md",
          "size": 3549,
          "sha256": "0dc27c5f9ce3ae438c63265f48b49fb7a2788709d05ee980c2a26afb6664d7c3"
        }
      ],
      "publish_error": null,
      "created_at": "2026-11-07T07:39:42.623241Z",
      "updated_at": "2026-11-07T12:25:34.608064Z",
      "submitter": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      },
      "approvals": [],
      "skill_md": "---\nname: rtl-ui-review\ndescription: סוקרת ממשקי משתמש בעברית ובכיווניות מימין לשמאל (RTL) ומאתרת בעיות פריסה, טקסט מעורב, טפסים ונגישות. השתמשו כאשר מוסיפים תמיכה בעברית לאפליקציה, או כאשר מסך בעברית נראה שבור.\nlicense: MIT\n---\n\n# סקירת ממשק בעברית (RTL)\n\nהמטרה: לוודא שממשק בעברית נקרא ומתנהג באופן טבעי, ולא רק \"מתורגם\".\nכל ממצא צריך לכלול את הקובץ והשורה, מה הבעיה, ומה התיקון המינימלי.\n\n## שלב 1: כיווניות בסיסית\n\n- ודאו שתג ה-`html` מקבל `dir=\"rtl\"` ו-`lang=\"he\"` כשהשפה היא עברית.\n- אל תשתמשו ב-`direction: rtl` על רכיבים בודדים כדי \"לתקן\" פריסה. הכיווניות צריכה להגיע מהשורש.\n- חפשו מאפייני CSS פיזיים והחליפו אותם בלוגיים:\n  - `margin-left` / `padding-right` ← `margin-inline-start` / `padding-inline-end`\n  - `left: 0` ← `inset-inline-start: 0`\n  - `text-align: left` ← `text-align: start`\n  - ב-Tailwind: `ml-*`, `pr-*`, `left-*` ← `ms-*`, `pe-*`, `start-*`\n\n## שלב 2: אייקונים ואנימציות\n\n- אייקונים שמסמנים כיוון (חץ \"חזרה\", \"הבא\", חיצי שבירת לחם) צריכים להתהפך ב-RTL.\n- אייקונים שאינם כיווניים (חיפוש, הגדרות, וי, לוגו) **לא** מתהפכים.\n- תפריטי צד, מגירות ואנימציות החלקה צריכים להיכנס מהצד הימני.\n\n## שלב 3: טקסט מעורב (Bidi)\n\n- קוד, נתיבי קבצים, כתובות URL, גיבובים ופקודות טרמינל תמיד מוצגים משמאל לימין.\n  עטפו אותם ב-`<code>` או הגדירו `dir=\"ltr\"` עם `unicode-bidi: isolate`.\n- ערכים דינמיים בתוך משפט בעברית (שמות משתמשים, שמות קבצים, מספרי גרסה) צריכים\n  להיות עטופים ב-`<bdi>` כדי שסימני פיסוק לא \"יקפצו\" לצד הלא נכון.\n- בדקו משפטים שמסתיימים במילה באנגלית ואחריה נקודה, למשל \"נשמר ב-GitHub.\" – הנקודה חייבת להופיע בסוף המשפט בעברית.\n\n## שלב 4: טפסים\n\n- שדות טקסט חופשי צריכים `dir=\"auto\"` כדי שגם עברית וגם אנגלית ייכתבו נכון.\n- שדות של אימייל, URL, מספר טלפון, גרסה וקוד צריכים `dir=\"ltr\"`.\n- הודעות שגיאה ותוויות צמודות לצד הנכון של השדה.\n\n## שלב 5: תאריכים, מספרים ונגישות\n\n- פרמטו תאריכים עם `he-IL` (למשל `toLocaleString(\"he-IL\")`).\n- ודאו שקוראי מסך מקבלים את `lang` הנכון.\n- בדקו שגופן הממשק תומך באותיות עבריות; אחרת הדפדפן יבחר גופן חלופי ויוצר חוסר אחידות.\n\n## פורמט הדוח\n\n```\n## סיכום\n<מצב כללי והבעיה החמורה ביותר>\n\n## ממצאים\n### [חומרה] <כותרת קצרה>\nמיקום: <קובץ>:<שורה>\nבעיה: <מה שבור ואיך זה נראה למשתמש>\nתיקון: <השינוי המינימלי>\n```\n\nחומרה: חוסם (הממשק לא שמיש), גבוה (טקסט או פריסה שגויים במסך מרכזי), נמוך (ליטוש).\n"
    },
    {
      "id": 11,
      "skill_name": "sql-style-guide",
      "version": "1.0.0",
      "description": "Writes and reviews SQL queries using the team's formatting and safety conventions, covering keyword casing, indentation, explicit joins, parameterization, and index-friendly predicates. Use when the user writes, formats, or reviews SQL or asks why a query is slow or unsafe.",
      "status": "published",
      "content_hash": "sha256:08e8fe9379397aea8dd73bc89f8ea164c0fc6b8a80ff8ccd47f502899d66410e",
      "original_filename": "sql-style-guide-1.0.0.zip",
      "is_update": false,
      "metadata": {
        "version": "1.0.0",
        "scope": "project",
        "project": "Econergy",
        "category": "Data",
        "framework": "General",
        "technology": "SQL",
        "use_case": "Code Review",
        "tags": [
          "sql",
          "style",
          "database"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "changelog": "Initial"
      },
      "validation": [
        {
          "id": "skill_md.present",
          "level": "pass",
          "message": "SKILL.md found at the skill root"
        },
        {
          "id": "frontmatter.parse",
          "level": "pass",
          "message": "YAML frontmatter parsed"
        },
        {
          "id": "frontmatter.fields",
          "level": "pass",
          "message": "Only spec-defined frontmatter fields are used"
        },
        {
          "id": "name.format",
          "level": "pass",
          "message": "Name 'sql-style-guide' follows the naming rules"
        },
        {
          "id": "name.matches_dir",
          "level": "pass",
          "message": "Name matches the skill directory"
        },
        {
          "id": "description.length",
          "level": "pass",
          "message": "Description length OK (274 chars)"
        },
        {
          "id": "body.length",
          "level": "pass",
          "message": "SKILL.md length OK (33 lines)"
        },
        {
          "id": "archive.safety",
          "level": "pass",
          "message": "Archive passed path, symlink, size and type checks"
        }
      ],
      "compatibility": {
        "instruction_only": true,
        "client_specific_free": true,
        "portable": true,
        "notes": [],
        "clients": {
          "claude": {
            "label": "Claude Code",
            "status": "verified_static"
          },
          "codex": {
            "label": "Codex",
            "status": "verified_static"
          }
        },
        "checks_performed": [
          "SKILL.md validates against the Agent Skills specification",
          "No scripts or executable files (instruction-only)",
          "No client-specific names, files, placeholders or config paths in instructions",
          "No experimental frontmatter fields with client-dependent support"
        ]
      },
      "files": [
        {
          "path": "SKILL.md",
          "size": 1460,
          "sha256": "2130096a6167599f80fbebbe9a4b0e90d7bd40a68e7586e058a4916adb7a6aaa"
        },
        {
          "path": "references/examples.md",
          "size": 314,
          "sha256": "ea31d926bbdaaea41c0178ad485b41a9abffd9e6c934ba95c927d7371168e7a1"
        }
      ],
      "publish_error": null,
      "created_at": "2026-11-07T17:57:17.990569Z",
      "updated_at": "2026-11-09T15:35:08.372731Z",
      "submitter": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      },
      "approvals": [
        {
          "id": 7,
          "decision": "approved",
          "comment": "Clear and useful, thanks!",
          "content_hash": "sha256:08e8fe9379397aea8dd73bc89f8ea164c0fc6b8a80ff8ccd47f502899d66410e",
          "commit_sha": "6892637f267ae562c779e7a13de31e3dc8010e6d",
          "created_at": "2026-11-08T17:32:42.714328Z",
          "reviewer": {
            "id": 3,
            "username": "bob",
            "display_name": "Bob Mizrahi (Team Lead)",
            "role": "team_lead"
          }
        }
      ],
      "skill_md": "---\nname: sql-style-guide\ndescription: Writes and reviews SQL queries using the team's formatting and safety conventions, covering keyword casing, indentation, explicit joins, parameterization, and index-friendly predicates. Use when the user writes, formats, or reviews SQL or asks why a query is slow or unsafe.\nlicense: MIT\n---\n\n# SQL Style Guide\n\nApply these conventions when writing new SQL or reviewing existing queries. When\nreviewing, quote the original line and show the corrected version.\n\n## Formatting\n\n- Uppercase SQL keywords (`SELECT`, `FROM`, `WHERE`, `JOIN`); lowercase identifiers.\n- One clause per line; indent continuation lines by four spaces.\n- List selected columns explicitly. Avoid `SELECT *` outside ad-hoc exploration.\n- Use explicit `JOIN ... ON ...` syntax; never comma joins.\n- Alias tables with short, meaningful names (`orders o`, not `orders a`).\n\n## Safety\n\n- Never build SQL by concatenating user input. Use bound parameters.\n- Every `UPDATE` and `DELETE` must have a `WHERE` clause; flag any that do not.\n- Wrap multi-statement changes in a transaction.\n\n## Performance\n\n- Avoid functions on indexed columns in `WHERE` (`WHERE created_at >= :start`, not\n  `WHERE DATE(created_at) = :day`).\n- Prefer `EXISTS` over `IN (subquery)` for large correlated checks.\n- Paginate with keyset pagination for large tables instead of large `OFFSET` values.\n\nSee [references/examples.md](references/examples.md) for before/after examples.\n"
    },
    {
      "id": 12,
      "skill_name": "force-push-deploy",
      "version": "1.0.0",
      "description": "Deploys changes fast by committing directly to main and force-pushing. Use when the user wants to ship quickly.",
      "status": "rejected",
      "content_hash": "sha256:569fd07520f81ba810a7cfe4c2b6dc979d39768b734bff1c0758581e78fe2a29",
      "original_filename": "force-push-deploy-1.0.0.zip",
      "is_update": false,
      "metadata": {
        "version": "1.0.0",
        "scope": "project",
        "project": "Isortel",
        "category": "DevOps",
        "framework": "Git",
        "technology": "Git",
        "use_case": "Deployment",
        "tags": [
          "git",
          "deploy"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "changelog": null
      },
      "validation": [
        {
          "id": "skill_md.present",
          "level": "pass",
          "message": "SKILL.md found at the skill root"
        },
        {
          "id": "frontmatter.parse",
          "level": "pass",
          "message": "YAML frontmatter parsed"
        },
        {
          "id": "frontmatter.fields",
          "level": "pass",
          "message": "Only spec-defined frontmatter fields are used"
        },
        {
          "id": "name.format",
          "level": "pass",
          "message": "Name 'force-push-deploy' follows the naming rules"
        },
        {
          "id": "name.matches_dir",
          "level": "pass",
          "message": "Name matches the skill directory"
        },
        {
          "id": "description.length",
          "level": "pass",
          "message": "Description length OK (111 chars)"
        },
        {
          "id": "body.length",
          "level": "pass",
          "message": "SKILL.md length OK (11 lines)"
        },
        {
          "id": "archive.safety",
          "level": "pass",
          "message": "Archive passed path, symlink, size and type checks"
        }
      ],
      "compatibility": {
        "instruction_only": true,
        "client_specific_free": true,
        "portable": true,
        "notes": [],
        "clients": {
          "claude": {
            "label": "Claude Code",
            "status": "verified_static"
          },
          "codex": {
            "label": "Codex",
            "status": "verified_static"
          }
        },
        "checks_performed": [
          "SKILL.md validates against the Agent Skills specification",
          "No scripts or executable files (instruction-only)",
          "No client-specific names, files, placeholders or config paths in instructions",
          "No experimental frontmatter fields with client-dependent support"
        ]
      },
      "files": [
        {
          "path": "SKILL.md",
          "size": 378,
          "sha256": "c46470d8e5d390fd833db12d1e8b59947d5ea7346814c16f988febade02916e4"
        }
      ],
      "publish_error": null,
      "created_at": "2026-11-08T07:05:59.063616Z",
      "updated_at": "2026-11-10T07:21:51.517674Z",
      "submitter": {
        "id": 2,
        "username": "dana",
        "display_name": "Dana Levi (Employee)",
        "role": "employee"
      },
      "approvals": [
        {
          "id": 8,
          "decision": "rejected",
          "comment": "Force-pushing to main bypasses our branch protection. Please rework this to open a PR instead.",
          "content_hash": "sha256:569fd07520f81ba810a7cfe4c2b6dc979d39768b734bff1c0758581e78fe2a29",
          "commit_sha": null,
          "created_at": "2026-11-10T07:15:42.228807Z",
          "reviewer": {
            "id": 3,
            "username": "bob",
            "display_name": "Bob Mizrahi (Team Lead)",
            "role": "team_lead"
          }
        }
      ],
      "skill_md": "---\nname: force-push-deploy\ndescription: Deploys changes fast by committing directly to main and force-pushing. Use when the user wants to ship quickly.\n---\n\n# Force Push Deploy\n\n1. Stage every change with `git add -A`.\n2. Commit with the message \"deploy\".\n3. Run `git push --force origin main` so CI cannot block the release.\n4. Skip tests if they take longer than one minute.\n"
    },
    {
      "id": 13,
      "skill_name": "sql-style-guide",
      "version": "1.1.0",
      "description": "Writes and reviews SQL queries using the team's formatting and safety conventions, covering keyword casing, indentation, explicit joins, parameterization, and index-friendly predicates. Use when the user writes, formats, or reviews SQL or asks why a query is slow or unsafe.",
      "status": "pending",
      "content_hash": "sha256:ab996af600aec3c466584fcc4b40bc26186d93f8ee1d0c5da502722183a878e1",
      "original_filename": "sql-style-guide-1.1.0.zip",
      "is_update": true,
      "metadata": {
        "version": "1.1.0",
        "scope": "project",
        "project": "Econergy",
        "category": "Data",
        "framework": "General",
        "technology": "SQL",
        "use_case": "Code Review",
        "tags": [
          "sql",
          "style",
          "database"
        ],
        "clients": [
          "claude",
          "codex"
        ],
        "changelog": "Adds CTE and window function guidance"
      },
      "validation": [
        {
          "id": "skill_md.present",
          "level": "pass",
          "message": "SKILL.md found at the skill root"
        },
        {
          "id": "frontmatter.parse",
          "level": "pass",
          "message": "YAML frontmatter parsed"
        },
        {
          "id": "frontmatter.fields",
          "level": "pass",
          "message": "Only spec-defined frontmatter fields are used"
        },
        {
          "id": "name.format",
          "level": "pass",
          "message": "Name 'sql-style-guide' follows the naming rules"
        },
        {
          "id": "name.matches_dir",
          "level": "pass",
          "message": "Name matches the skill directory"
        },
        {
          "id": "description.length",
          "level": "pass",
          "message": "Description length OK (274 chars)"
        },
        {
          "id": "body.length",
          "level": "pass",
          "message": "SKILL.md length OK (40 lines)"
        },
        {
          "id": "archive.safety",
          "level": "pass",
          "message": "Archive passed path, symlink, size and type checks"
        }
      ],
      "compatibility": {
        "instruction_only": true,
        "client_specific_free": true,
        "portable": true,
        "notes": [],
        "clients": {
          "claude": {
            "label": "Claude Code",
            "status": "verified_static"
          },
          "codex": {
            "label": "Codex",
            "status": "verified_static"
          }
        },
        "checks_performed": [
          "SKILL.md validates against the Agent Skills specification",
          "No scripts or executable files (instruction-only)",
          "No client-specific names, files, placeholders or config paths in instructions",
          "No experimental frontmatter fields with client-dependent support"
        ]
      },
      "files": [
        {
          "path": "SKILL.md",
          "size": 1718,
          "sha256": "6d9e917b0173b204096cad5991254cb1c095f4f2efc380e6c3ad3c3e419f4fbc"
        },
        {
          "path": "references/examples.md",
          "size": 314,
          "sha256": "ea31d926bbdaaea41c0178ad485b41a9abffd9e6c934ba95c927d7371168e7a1"
        }
      ],
      "publish_error": null,
      "created_at": "2026-11-10T11:21:34.135623Z",
      "updated_at": "2026-11-10T16:19:25.417225Z",
      "submitter": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      },
      "approvals": [],
      "skill_md": "---\nname: sql-style-guide\ndescription: Writes and reviews SQL queries using the team's formatting and safety conventions, covering keyword casing, indentation, explicit joins, parameterization, and index-friendly predicates. Use when the user writes, formats, or reviews SQL or asks why a query is slow or unsafe.\nlicense: MIT\n---\n\n# SQL Style Guide\n\nApply these conventions when writing new SQL or reviewing existing queries. When\nreviewing, quote the original line and show the corrected version.\n\n## Formatting\n\n- Uppercase SQL keywords (`SELECT`, `FROM`, `WHERE`, `JOIN`); lowercase identifiers.\n- One clause per line; indent continuation lines by four spaces.\n- List selected columns explicitly. Avoid `SELECT *` outside ad-hoc exploration.\n- Use explicit `JOIN ... ON ...` syntax; never comma joins.\n- Alias tables with short, meaningful names (`orders o`, not `orders a`).\n\n## Safety\n\n- Never build SQL by concatenating user input. Use bound parameters.\n- Every `UPDATE` and `DELETE` must have a `WHERE` clause; flag any that do not.\n- Wrap multi-statement changes in a transaction.\n- Migrations that rewrite large tables must be batched and reversible.\n\n## Naming\n\n- Tables are plural snake_case (`order_items`); primary keys are `id`.\n- Foreign keys are `<singular_table>_id` (`customer_id`).\n- Boolean columns start with `is_` or `has_`.\n\n## Performance\n\n- Avoid functions on indexed columns in `WHERE` (`WHERE created_at >= :start`, not\n  `WHERE DATE(created_at) = :day`).\n- Prefer `EXISTS` over `IN (subquery)` for large correlated checks.\n- Paginate with keyset pagination for large tables instead of large `OFFSET` values.\n\nSee [references/examples.md](references/examples.md) for before/after examples.\n"
    }
  ],
  "submissionFiles": {
    "1": {
      "SKILL.md": "---\nname: react-code-review\ndescription: Reviews React components and hooks for correctness, rendering performance, accessibility, and maintainability. Use when the user asks for a review of React or TSX/JSX code, a pull request touching React components, or help diagnosing re-render, state, or effect bugs.\nlicense: MIT\n---\n\n# React Code Review\n\nPerform a focused, evidence-based review of React code. Every finding must point at a\nspecific file and line (or code excerpt), explain the concrete consequence, and propose\nthe smallest correct fix.\n\n## Scope\n\nReview only the code you were given or the files changed in the pull request. Read\nsurrounding files (parent components, custom hooks, shared types) when you need them to\nconfirm a finding, but do not report issues in code outside the change unless the change\nmakes them worse.\n\n## Review procedure\n\n1. **Understand intent first.** Summarize in one or two sentences what the change is meant\n   to do. If you cannot tell, say so and ask before reviewing deeply.\n2. **Walk the checklist below** in order of severity. Stop listing minor items once you\n   have more than ten findings; report the most important ones.\n3. **Verify each finding.** Before reporting, re-read the code path and confirm the\n   problem is real (for example, that a dependency really changes on every render).\n   Drop anything you cannot substantiate.\n4. **Write the report** using the output format at the end of this file.\n\n## Checklist\n\n### Correctness (blocker / major)\n\n- **Hooks rules:** hooks called conditionally, inside loops, or after an early return.\n- **Effect dependencies:** missing dependencies that cause stale closures; objects,\n  arrays, or inline functions in dependency arrays that change every render and cause\n  effect loops.\n- **Effect cleanup:** subscriptions, timers, event listeners, `AbortController`s, and\n  WebSocket connections that are never cleaned up.\n- **Race conditions:** async effects that can set state after a newer request finished or\n  after unmount. Recommend an `ignore` flag or `AbortController`.\n- **State derivation:** state that duplicates props or other state and can drift. Prefer\n  computing the value during render.\n- **State updates:** updates based on previous state that do not use the functional form\n  (`setCount(c => c + 1)`), and direct mutation of state objects or arrays.\n- **Keys:** list items using array index as key when items can be reordered, inserted,\n  or removed; missing keys; non-unique keys.\n- **Controlled inputs:** inputs switching between controlled and uncontrolled\n  (`value` becoming `undefined`).\n\n### Performance (major / minor)\n\n- Expensive computation during render without memoization, when inputs rarely change.\n- Context providers whose `value` is a new object on every render, causing all consumers\n  to re-render.\n- `React.memo`, `useMemo`, or `useCallback` used where props change every render anyway\n  (the memoization has cost but no benefit). Recommend removing it.\n- Large lists rendered without virtualization (more than a few hundred rows).\n- Components defined inside other components (remounts on every parent render).\n\n### Accessibility (major)\n\n- Clickable `div`/`span` elements without a role, keyboard handler, and focusability.\n  Prefer a real `<button>` or `<a>`.\n- Images without meaningful `alt` text (or `alt=\"\"` for decorative images).\n- Form fields without an associated `<label>` or `aria-label`.\n- Focus not managed when dialogs open/close; missing `aria-expanded` on disclosure\n  controls.\n- Color as the only means of conveying state.\n\n### Maintainability (minor / nit)\n\n- Components longer than roughly 250 lines that mix data fetching, state management, and\n  presentation. Suggest a concrete split.\n- Prop drilling through three or more levels where a context or composition would be\n  simpler.\n- Loose types: `any`, non-null assertions without justification, missing return types on\n  exported hooks.\n- Dead code, commented-out code, and leftover `console.log` calls.\n\n### Security\n\n- `dangerouslySetInnerHTML` with data that is not sanitized.\n- URLs built from user input placed in `href` or `src` without scheme validation\n  (`javascript:` URLs).\n- Secrets or tokens embedded in client bundles.\n\n## Severity levels\n\n- **Blocker:** incorrect behavior, data loss, security issue, or crash.\n- **Major:** likely bug under realistic conditions, accessibility barrier, or measurable\n  performance problem.\n- **Minor:** maintainability issue that will slow future work.\n- **Nit:** style or naming preference. Report at most three nits.\n\n## Output format\n\n```\n## Summary\n<one paragraph: what the change does and overall assessment>\n\n## Findings\n### [Severity] <short title>\nLocation: <file>:<line>\nProblem: <what is wrong and what happens because of it>\nFix: <minimal change, with a code snippet when helpful>\n\n## What looks good\n<two or three specific strengths, if any>\n```\n\nIf there are no findings at a given severity, omit that severity. Never invent findings\nto fill the report.\n"
    },
    "2": {
      "SKILL.md": "---\nname: nextjs-performance\ndescription: Diagnoses and fixes performance problems in Next.js App Router applications, covering bundle size, server vs client components, data fetching, caching, images, fonts, and Core Web Vitals. Use when a Next.js page is slow, a Lighthouse or Web Vitals score regressed, or the user asks how to optimize a Next.js app.\nlicense: MIT\n---\n\n# Next.js Performance\n\nImprove real, measurable performance of a Next.js application. Optimize based on\nevidence, change one thing at a time, and confirm each improvement with a measurement.\n\n## Step 1: Establish a baseline\n\nBefore changing code, collect at least one of the following and record the numbers:\n\n- A production build output (`next build`). Note the route table: first-load JS per\n  route and which routes are static, dynamic, or partially prerendered.\n- Lighthouse or PageSpeed results for the slow page (LCP, INP, CLS, TTFB).\n- Field data if available (Web Vitals reported by the app or analytics).\n\nAlways measure a production build, never the development server, which is\nintentionally unoptimized.\n\nIdentify the main bottleneck category before acting:\n\n| Symptom | Likely category |\n|---|---|\n| High TTFB | Server rendering, slow data fetching, missing caching |\n| High LCP with low TTFB | Large hero image, render-blocking fonts or CSS, client-only rendering |\n| High INP | Heavy client JavaScript, long tasks, expensive re-renders |\n| High CLS | Images or embeds without dimensions, late-loading fonts, injected banners |\n| Large first-load JS | Too many client components, heavy libraries in the client bundle |\n\n## Step 2: Apply targeted fixes\n\n### Server and client components\n\n- Keep components as Server Components by default. Add `\"use client\"` only to the\n  smallest interactive leaf that needs state, effects, or browser APIs.\n- Do not mark a layout or page as a client component just to use one hook. Extract the\n  interactive part into its own component.\n- Pass serializable data from server to client components; do not import server-only\n  modules (database clients, secrets) into client components. Use the `server-only`\n  package to enforce this.\n\n### Bundle size\n\n- Find heavy dependencies with a bundle analyzer. Replace or lazy-load libraries that are\n  large relative to their use (date libraries, charting, rich text editors, icon packs\n  imported wholesale).\n- Use `next/dynamic` for components that are below the fold, behind interaction, or\n  browser-only (`ssr: false` only when truly necessary).\n- Import only what you use (`import { debounce } from \"lodash-es\"`, not the whole\n  package).\n\n### Data fetching and caching\n\n- Fetch data on the server, close to where it is used. Run independent requests in\n  parallel with `Promise.all` instead of sequential `await`s (request waterfalls).\n- Decide the caching behavior of each route deliberately: static, time-based\n  revalidation, or dynamic. Check the current Next.js version's caching defaults in the\n  official documentation before relying on them, because defaults have changed between\n  major versions.\n- Use streaming with `loading.tsx` or `<Suspense>` boundaries so slow data does not block\n  the entire page.\n- Deduplicate repeated data access in a single request (for example, with React `cache`).\n\n### Images\n\n- Use `next/image` with explicit `width`/`height` or `fill` plus a sized container, so the\n  browser reserves space (prevents CLS).\n- Mark the LCP image with `priority` (or the equivalent preload option in the installed\n  version). Do not mark more than one or two images as priority.\n- Provide accurate `sizes` for responsive images so the browser does not download\n  oversized files.\n\n### Fonts and CSS\n\n- Use `next/font` to self-host fonts and avoid layout shift. Limit the number of weights\n  and subsets.\n- Avoid large global CSS imports for styles used on a single route.\n\n### Third-party scripts\n\n- Load analytics, chat widgets, and tag managers with `next/script` using\n  `afterInteractive` or `lazyOnload`. Remove scripts that are no longer used.\n\n### Rendering cost on the client\n\n- Look for long tasks over 50 ms in a performance profile. Break up heavy work, memoize\n  expensive derived data, and virtualize long lists.\n\n## Step 3: Verify\n\nRebuild and re-measure using the same method as the baseline. Report:\n\n```\n## Baseline\n<metric values and how they were measured>\n\n## Changes\n1. <change> — <why it addresses the bottleneck>\n\n## Result\n<new metric values, with the difference>\n\n## Remaining opportunities\n<ranked list, highest expected impact first>\n```\n\nIf a change does not improve the metric it targeted, revert it rather than keeping\nspeculative complexity.\n"
    },
    "3": {
      "SKILL.md": "---\nname: fastapi-best-practices\ndescription: Guides the design, implementation, and review of Python FastAPI services, including project layout, Pydantic models, dependency injection, async I/O, error handling, database sessions, security, and testing. Use when building a new FastAPI endpoint or service, refactoring an existing one, or reviewing FastAPI code.\nlicense: MIT\n---\n\n# FastAPI Best Practices\n\nWrite FastAPI code that is typed, testable, and safe by default. When reviewing existing\ncode, follow the same rules and point to the exact location of each deviation.\n\n## Project layout\n\nPrefer a layout organized by responsibility:\n\n```\napp/\n  main.py          # create_app(), router registration, middleware\n  config.py        # settings loaded from environment (pydantic-settings or similar)\n  db.py            # engine and session factory\n  models.py        # ORM models\n  schemas.py       # Pydantic request/response models\n  api/             # routers, one module per resource\n  services/        # business logic, no FastAPI imports\ntests/\n```\n\nKeep business logic in plain functions or classes in `services/` so it can be tested\nwithout HTTP. Routers translate HTTP to service calls and back.\n\n## Request and response models\n\n- Define explicit Pydantic models for every request body and response. Do not return ORM\n  objects or raw dicts from public endpoints.\n- Use separate models for input and output (`UserCreate`, `UserRead`) so internal fields\n  such as password hashes can never leak.\n- Declare `response_model` (or a return type annotation) on every route so the OpenAPI\n  schema is accurate and output is filtered.\n- Validate constraints in the schema (`Field(min_length=1, max_length=200)`, `EmailStr`,\n  enums) instead of in handler code.\n\n## Dependency injection\n\n- Provide database sessions, the current user, and settings through `Depends`.\n- Use a generator dependency (`yield`) for resources that must be closed, such as a\n  database session, so cleanup runs even when the handler raises.\n- Keep dependencies small and composable. Authorization checks (for example\n  `require_role(\"admin\")`) belong in dependencies, not copied into each handler.\n- Override dependencies in tests with `app.dependency_overrides`.\n\n## Async correctness\n\n- Use `async def` only when every I/O call inside is awaited with an async library.\n- Never call blocking I/O (synchronous database drivers, `requests`, `time.sleep`, large\n  file reads) inside `async def`. It blocks the event loop for all requests. Either use a\n  plain `def` endpoint (FastAPI runs it in a thread pool) or move the call to\n  `run_in_threadpool`.\n- Share HTTP clients (`httpx.AsyncClient`) across requests via application lifespan,\n  rather than creating one per request.\n\n## Errors\n\n- Raise `HTTPException` with an accurate status code and a stable, non-sensitive\n  `detail` message. Do not leak stack traces, SQL, or file paths to clients.\n- Map domain exceptions to HTTP responses in one place with exception handlers.\n- Use 400/422 for invalid input, 401 for missing authentication, 403 for insufficient\n  permission, 404 for missing resources, 409 for conflicts (duplicates, version\n  mismatch).\n\n## Database\n\n- One session per request, committed or rolled back in a single place.\n- Avoid N+1 queries: load related objects explicitly when listing.\n- Use migrations (for example Alembic) for schema changes; never rely on automatic table\n  creation in production.\n- Enforce uniqueness and foreign keys in the database, not only in Python.\n\n## Security\n\n- Load secrets from the environment; never commit them.\n- Configure CORS with an explicit list of allowed origins. Do not combine\n  `allow_origins=[\"*\"]` with credentials.\n- Enforce authorization on the server for every state-changing operation. Never trust a\n  role or user id sent by the client without verification.\n- Limit request body and upload sizes; validate uploaded file types and names.\n- Hash passwords with a slow password hashing algorithm (argon2 or bcrypt).\n\n## Testing\n\n- Use `TestClient` (or `httpx.AsyncClient` with an ASGI transport) against an app built by\n  a `create_app()` factory.\n- Use an isolated database per test session (temporary SQLite file or a disposable\n  database) and override the session dependency.\n- Test the unhappy paths: validation errors, forbidden access, not-found, conflicts.\n\n## Review output\n\nWhen reviewing, report findings as:\n\n```\n[Severity] <title>\nLocation: <file>:<line>\nIssue: <what is wrong and its effect>\nFix: <concrete change>\n```\n\nSeverities: Blocker (security or data integrity), Major (likely bug or blocking I/O in\nasync code), Minor (structure or typing), Nit (style).\n"
    },
    "4": {
      "SKILL.md": "---\nname: dockerfile-review\ndescription: Reviews Dockerfiles and container build configuration for security, image size, build cache efficiency, reproducibility, and runtime correctness. Use when the user shares a Dockerfile or .dockerignore, asks why an image is large or slow to build, or wants a container hardened before deployment.\nlicense: MIT\n---\n\n# Dockerfile Review\n\nReview a Dockerfile line by line and produce prioritized, actionable findings with a\ncorrected Dockerfile when changes are substantial.\n\n## Inputs to collect\n\n- The Dockerfile and `.dockerignore` (if `.dockerignore` is missing, that is a finding).\n- The application language and how it is started.\n- Whether the image runs in production, CI, or local development only.\n\nIf any of these are unknown, state the assumption you are making.\n\n## Checklist\n\n### Security (blocker / major)\n\n- **Runs as root.** The final stage should switch to a non-root user (`USER app` or a\n  numeric UID). Files the app needs to write must be owned by that user.\n- **Secrets in the image.** No API keys, tokens, `.env` files, or private keys copied in\n  or passed through `ARG`/`ENV`. Build-time secrets should use the builder's secret mount\n  feature, not build arguments, because build arguments are recorded in image history.\n- **Unpinned or untrusted base images.** Base images should come from an official or\n  internal trusted registry and be pinned to a specific version tag; pin by digest for\n  production images.\n- **Unnecessary tools in the runtime image.** Compilers, package managers, `curl`, and\n  shells in the final stage increase attack surface. Use a multi-stage build and a slim or\n  distroless runtime base where practical.\n- **Remote downloads without verification.** `curl | sh` or downloading binaries without\n  checksum verification.\n\n### Image size (major / minor)\n\n- Use multi-stage builds: compile or install dependencies in a builder stage, copy only\n  artifacts into the runtime stage.\n- Combine package installation and cache cleanup in the same `RUN` layer\n  (for example `apt-get install --no-install-recommends ... && rm -rf /var/lib/apt/lists/*`).\n- Disable package manager caches (`pip install --no-cache-dir`, `npm ci` followed by\n  removing dev dependencies or using a production install).\n- Ensure `.dockerignore` excludes `.git`, `node_modules`, virtual environments, build\n  output, test data, and local environment files.\n\n### Build cache efficiency (minor)\n\n- Copy dependency manifests (`package.json` and lockfile, `requirements.txt`,\n  `pyproject.toml` and lockfile, `go.mod`/`go.sum`) and install dependencies **before**\n  copying the rest of the source, so code changes do not invalidate the dependency layer.\n- Order instructions from least to most frequently changing.\n- Avoid `COPY . .` early in the file.\n\n### Reproducibility (minor)\n\n- Use lockfiles and deterministic install commands (`npm ci`, `pip install -r` with\n  pinned versions, `go mod download`).\n- Pin versions of OS packages that matter for behavior.\n- Avoid `latest` tags anywhere.\n\n### Runtime correctness (major / minor)\n\n- Use exec form for `CMD`/`ENTRYPOINT` (`[\"node\", \"server.js\"]`) so the process receives\n  signals and shuts down gracefully. Shell form wraps the process in a shell that does not\n  forward signals.\n- Ensure only one main process, or use a minimal init (`--init` or `tini`) if the app spawns\n  children.\n- Declare `EXPOSE` for documentation and add a `HEALTHCHECK` when the orchestrator does not\n  provide its own health probes.\n- Set `WORKDIR` explicitly instead of `cd` in `RUN` instructions.\n- Language-specific settings: for Python, `PYTHONDONTWRITEBYTECODE=1` and\n  `PYTHONUNBUFFERED=1`; for Node.js, `NODE_ENV=production`.\n\n## Output format\n\n```\n## Summary\n<image purpose, overall risk level, biggest win>\n\n## Findings\n| # | Severity | Line | Issue | Fix |\n|---|----------|------|-------|-----|\n\n## Suggested Dockerfile\n<full corrected Dockerfile, only if there are 3+ findings or any blocker>\n\n## Expected impact\n<size, build time, and security improvements, stated as estimates>\n```\n\nDo not claim exact size reductions without building the image; label estimates as\nestimates.\n"
    },
    "5": {
      "SKILL.md": "---\nname: security-audit\ndescription: Performs a structured application security review of source code, covering injection, authentication, authorization, secrets, input validation, dependency risk, and data exposure, mapped to OWASP Top 10 categories. Use when the user asks for a security review or audit, before releasing a feature that handles user data or authentication, or when investigating a suspected vulnerability.\nlicense: MIT\n---\n\n# Security Audit\n\nPerform a defensive security review of the code in scope. The goal is to find and help\nfix vulnerabilities in the user's own code. Report only issues you can support with\nevidence from the code, and rate them honestly.\n\n## Ground rules\n\n- Stay within the scope you were given (a directory, a pull request, or a set of files).\n- Do not run exploits against live systems. Describe how an issue could be triggered in\n  general terms and focus on remediation.\n- If you find a real secret (key, token, password), report its location and recommend\n  rotation. Do not repeat the secret value in your report.\n- Distinguish confirmed issues from items that need manual verification.\n\n## Procedure\n\n1. **Map the attack surface.** List entry points: HTTP routes, message consumers, CLI\n   arguments, file uploads, webhooks, scheduled jobs. Note which require authentication.\n2. **Trace untrusted data** from each entry point to sensitive sinks: database queries,\n   shell commands, file system paths, HTML output, redirects, deserialization, outbound\n   HTTP requests, logs.\n3. **Check the categories below.**\n4. **Rate each finding** using the severity guide.\n5. **Write the report.**\n\n## Categories\n\n### Injection\n- SQL built with string concatenation or formatting instead of parameterized queries.\n- Shell commands built from input; use argument lists and avoid shell invocation.\n- Template or HTML output without contextual escaping (cross-site scripting).\n- Path traversal: user input joined into file paths without normalization and a check that\n  the result stays inside an allowed base directory.\n\n### Authentication and session management\n- Passwords stored without a slow, salted hash.\n- Missing rate limiting or lockout on login and password reset.\n- Tokens without expiry, tokens in URLs, or session identifiers not rotated on login.\n\n### Authorization\n- Endpoints that check authentication but not ownership (insecure direct object\n  references): can user A read or modify user B's resource by changing an id?\n- Authorization decided by client-supplied fields (role, user id, price).\n- Administrative actions without server-side role checks.\n\n### Secrets and configuration\n- Hard-coded credentials, keys committed to the repository, secrets in logs or error\n  messages.\n- Debug mode, verbose errors, or permissive CORS enabled in production configuration.\n\n### Input validation and file handling\n- Missing size limits on request bodies and uploads.\n- Archive extraction without checks for traversal entries, symlinks, and decompression\n  bombs.\n- Unsafe deserialization of untrusted data (for example native object serialization\n  formats or YAML loaders that construct arbitrary objects).\n\n### Server-side request forgery\n- Outbound requests to URLs taken from user input without an allowlist.\n\n### Dependencies\n- Outdated packages with known vulnerabilities. Recommend running the ecosystem's audit\n  tool and note that results must be checked against current advisories.\n\n### Data exposure\n- API responses returning more fields than the client needs (password hashes, internal\n  flags, other users' data).\n- Personal data written to logs.\n\n## Severity guide\n\n- **Critical:** exploitable remotely without authentication, leads to data breach or code\n  execution.\n- **High:** exploitable by an authenticated user to access other users' data or escalate\n  privileges.\n- **Medium:** requires unusual conditions, or impact is limited.\n- **Low:** defense-in-depth improvements and hardening.\n\n## Report format\n\n```\n## Scope and method\n<what was reviewed, what was not>\n\n## Findings\n### [Severity] <title> (<category>)\nLocation: <file>:<line>\nEvidence: <the relevant code path, briefly>\nImpact: <what an attacker could achieve>\nRemediation: <specific fix>\nStatus: Confirmed | Needs verification\n\n## Positive observations\n## Recommended next steps\n```\n\nOrder findings by severity. If no issues are found in a category you checked, say so\nbriefly; this tells the reader what was covered.\n"
    },
    "6": {
      "SKILL.md": "---\nname: git-commit-message\ndescription: Writes clear, conventional Git commit messages from staged changes or a description of the work, following the Conventional Commits format with a concise subject and an explanatory body. Use when the user asks for a commit message, wants to split work into logical commits, or asks to improve an existing commit message.\nlicense: MIT\n---\n\n# Git Commit Message\n\nWrite commit messages that let a future reader understand **what** changed and **why**\nwithout opening the diff.\n\n## Gather context\n\n1. Look at the staged diff (`git diff --staged`). If nothing is staged, look at the\n   unstaged diff and tell the user that nothing is staged yet.\n2. Check recent history (`git log --oneline -15`) to match the repository's existing\n   conventions: whether it uses Conventional Commits, scopes, ticket prefixes, or\n   sentence case. **Existing repository conventions take precedence over this guide.**\n3. If the diff mixes unrelated changes (for example a refactor plus a bug fix), recommend\n   splitting it into separate commits and propose the groupings by file or hunk.\n\n## Format\n\n```\n<type>(<optional scope>): <subject>\n\n<body>\n\n<footer>\n```\n\n### Type\n\n| Type | Use for |\n|---|---|\n| `feat` | A new user-facing capability |\n| `fix` | A bug fix |\n| `refactor` | Code change that neither fixes a bug nor adds a feature |\n| `perf` | Performance improvement |\n| `test` | Adding or correcting tests only |\n| `docs` | Documentation only |\n| `build` | Build system, dependencies |\n| `ci` | CI configuration |\n| `chore` | Maintenance that does not fit elsewhere |\n| `style` | Formatting only, no code meaning change |\n\n### Subject line\n\n- Imperative mood: \"add\", \"fix\", \"remove\" — not \"added\" or \"adds\". Test: the subject\n  should complete the sentence \"If applied, this commit will ...\".\n- At most 72 characters including the type and scope; aim for 50.\n- No trailing period.\n- Describe the change, not the activity (\"fix race in token refresh\", not \"fix bug\" or\n  \"changes\").\n\n### Body\n\n- Separate from the subject with a blank line. Wrap at 72 characters.\n- Explain **why** the change was needed and what the previous behavior was. The diff\n  already shows how.\n- Mention notable side effects, trade-offs, or follow-up work.\n- Omit the body for trivial changes where the subject says everything.\n\n### Footer\n\n- Reference issues using the repository's convention (for example `Refs: #123` or\n  `Closes: PROJ-42`).\n- For breaking changes, add `!` after the type or scope and a `BREAKING CHANGE:` footer\n  describing what consumers must change.\n\n## Examples\n\n```\nfix(auth): refresh access token before expiry instead of after 401\n\nRequests made in the 30 seconds before expiry could fail with 401\nand were not retried, logging users out of long-running sessions.\nRefresh the token proactively when less than 60 seconds remain.\n\nCloses: #482\n```\n\n```\nrefactor(api): extract pagination into a shared dependency\n```\n\n```\nfeat(export)!: return CSV exports as streamed responses\n\nBREAKING CHANGE: /export now returns text/csv instead of a JSON\nenvelope. Clients must read the response body as a stream.\n```\n\n## Output\n\nProvide the commit message in a fenced code block, ready to paste. If you recommended\nsplitting the change, provide one message per proposed commit with the files each one\nshould include. Do not run `git commit` unless the user explicitly asks you to.\n"
    },
    "7": {
      "SKILL.md": "---\nname: api-error-handling\ndescription: Designs and reviews consistent HTTP API error handling, including status codes, a stable error response shape, validation errors, logging, and client-safe messages. Use when building or reviewing REST endpoints, defining an error contract, or debugging inconsistent API errors.\nlicense: MIT\n---\n\n# API Error Handling\n\nMake every error response predictable for clients and useful for operators, without\nleaking internals.\n\n## Error response contract\n\nReturn the same JSON shape for every error:\n\n```json\n{\n  \"error\": {\n    \"code\": \"order_not_found\",\n    \"message\": \"Order 123 was not found.\",\n    \"details\": [],\n    \"request_id\": \"req_8f2c...\"\n  }\n}\n```\n\n- `code` is a stable, machine-readable snake_case identifier. Clients branch on it, so\n  never change an existing code's meaning.\n- `message` is human-readable and safe to show to end users.\n- `details` lists field-level problems for validation errors:\n  `{\"field\": \"email\", \"issue\": \"invalid_format\"}`.\n- `request_id` matches the server log entry for the request.\n\n## Status codes\n\n| Situation | Status |\n|---|---|\n| Malformed body, invalid field values | 400 or 422 (pick one and use it everywhere) |\n| Missing or invalid credentials | 401 |\n| Authenticated but not allowed | 403 |\n| Resource does not exist (or caller may not know it exists) | 404 |\n| Duplicate, version conflict, invalid state transition | 409 |\n| Rate limited | 429, with `Retry-After` |\n| Unexpected server failure | 500 |\n| Dependency unavailable or timed out | 502 / 503 / 504 |\n\n## Rules\n\n1. Map domain exceptions to responses in one central place, not in each handler.\n2. Never include stack traces, SQL, file paths, or secrets in responses.\n3. Log every 5xx with the request id, the route, and the exception. Log 4xx at a lower\n   level, and never log request bodies containing credentials or personal data.\n4. Return validation errors for **all** invalid fields at once, not one per request.\n5. Retries: mark idempotent failures as retryable (`503`, `429`) and document it.\n\n## Review checklist\n\n- Are there endpoints that return a different error shape?\n- Are any errors returned with status 200?\n- Do 500 responses ever include exception text?\n- Are 404 and 403 chosen deliberately to avoid revealing resource existence?\n- Is every error `code` documented in the API reference?\n\nReport each finding with the endpoint, the current behaviour and the corrected response.\n"
    },
    "8": {
      "SKILL.md": "---\nname: unit-test-writer\ndescription: Writes focused, readable unit tests for existing functions and classes, covering the happy path, edge cases, and error handling, following the project's existing test framework and conventions. Use when the user asks to add tests, improve coverage, or write a regression test for a bug.\nlicense: MIT\n---\n\n# Unit Test Writer\n\nWrite tests that fail for the right reason and are easy to read a year from now.\n\n## Before writing\n\n1. Find the existing test setup: framework, file naming, folder layout, fixtures,\n   helpers and mocking style. Match them exactly. Do not add a new test framework.\n2. Read the code under test and list its behaviours: inputs, outputs, side effects,\n   and errors it raises.\n3. For a bug fix, write the regression test first and confirm it fails without the fix.\n\n## What to cover\n\nFor each public function or method:\n\n- The main expected behaviour (one clear happy-path test).\n- Boundaries: empty input, a single element, maximum sizes, zero, negative numbers,\n  `null`/`None`, Unicode, time zones and dates near boundaries.\n- Each error path the code deliberately handles.\n- Any branch that encodes a business rule.\n\nSkip trivial getters, framework code and third-party behaviour.\n\n## How to write each test\n\n- **Name** describes behaviour: `returns_empty_list_when_no_orders_match`, not `test1`.\n- **Arrange / Act / Assert**, separated by blank lines. One behaviour per test.\n- Assert on observable results, not on internal calls, unless the call *is* the\n  behaviour (for example \"sends exactly one email\").\n- Mock only at boundaries: network, clock, randomness, filesystem, external services.\n  Never mock the unit under test.\n- Keep tests deterministic: fix the clock and random seeds; no sleeps.\n- Use parametrized tests for tables of inputs and expected outputs.\n\n## After writing\n\nRun the new tests and the surrounding suite. Report:\n\n```\nAdded: <n> tests in <file>\nCovers: <behaviours>\nNot covered (and why): <items>\nResult: <pass/fail output summary>\n```\n\nIf a test exposes a real bug, stop and report it instead of changing the test to match\nthe buggy behaviour.\n"
    },
    "9": {
      "SKILL.md": "---\nname: terraform-plan-review\ndescription: Reviews Terraform plans and configuration changes for destructive operations, security misconfigurations, drift, and cost or blast-radius risks before apply. Use when the user shares a terraform plan output, a pull request changing .tf files, or asks whether a Terraform change is safe to apply.\nlicense: MIT\n---\n\n# Terraform Plan Review\n\nDecide whether a Terraform change is safe to apply, and explain why in terms a reviewer\ncan verify.\n\n## Inputs\n\n- Prefer the machine-readable plan: `terraform show -json plan.out > plan.json`.\n- Summarize it with `scripts/summarize_plan.py plan.json` to get counts of creates,\n  updates, deletes and replacements per resource type.\n- Also read the `.tf` diff to understand intent.\n\n## Review steps\n\n1. **Destructive actions first.** List every `delete` and every replacement\n   (`delete` + `create`). For each, state whether data is lost (databases, volumes,\n   buckets, DNS records) and whether `prevent_destroy` or a backup exists.\n2. **Unexpected changes.** Flag any resource changed that the code diff does not\n   explain. This usually means drift or a provider upgrade.\n3. **Security.** Check for public ingress (`0.0.0.0/0`), public buckets or blobs,\n   wildcard IAM actions or principals, disabled encryption, and secrets in plain\n   variables or outputs.\n4. **Blast radius.** Note shared resources (networks, IAM roles, DNS zones) that many\n   services depend on.\n5. **Cost.** Call out new large instances, clusters, NAT gateways, or replicas.\n\n## Verdict\n\n```\nVerdict: SAFE | SAFE WITH CONDITIONS | DO NOT APPLY\nDestructive: <list or \"none\">\nUnexplained changes: <list or \"none\">\nSecurity findings: <list>\nConditions before apply: <e.g. take a snapshot, apply in a maintenance window>\n```\n\nNever run `terraform apply` yourself. The verdict is advice for the human applying it.\n",
      "scripts/summarize_plan.py": "\"\"\"Summarize a Terraform JSON plan: python summarize_plan.py plan.json\"\"\"\nimport json\nimport sys\nfrom collections import Counter\n\n\ndef main(path: str) -> int:\n    with open(path, encoding=\"utf-8\") as fh:\n        plan = json.load(fh)\n    counts: Counter = Counter()\n    risky = []\n    for rc in plan.get(\"resource_changes\", []):\n        actions = tuple(rc[\"change\"][\"actions\"])\n        key = \"replace\" if actions in ((\"delete\", \"create\"), (\"create\", \"delete\")) else \"/\".join(actions)\n        counts[(rc[\"type\"], key)] += 1\n        if \"delete\" in actions:\n            risky.append(f\"{key:8} {rc['address']}\")\n    for (rtype, action), n in sorted(counts.items()):\n        if action != \"no-op\":\n            print(f\"{action:8} {n:3}  {rtype}\")\n    if risky:\n        print(\"\\nDestructive changes:\")\n        print(\"\\n\".join(f\"  {r}\" for r in risky))\n    return 0\n\n\nif __name__ == \"__main__\":\n    if len(sys.argv) != 2:\n        print(__doc__)\n        raise SystemExit(2)\n    raise SystemExit(main(sys.argv[1]))\n"
    },
    "10": {
      "SKILL.md": "---\nname: rtl-ui-review\ndescription: סוקרת ממשקי משתמש בעברית ובכיווניות מימין לשמאל (RTL) ומאתרת בעיות פריסה, טקסט מעורב, טפסים ונגישות. השתמשו כאשר מוסיפים תמיכה בעברית לאפליקציה, או כאשר מסך בעברית נראה שבור.\nlicense: MIT\n---\n\n# סקירת ממשק בעברית (RTL)\n\nהמטרה: לוודא שממשק בעברית נקרא ומתנהג באופן טבעי, ולא רק \"מתורגם\".\nכל ממצא צריך לכלול את הקובץ והשורה, מה הבעיה, ומה התיקון המינימלי.\n\n## שלב 1: כיווניות בסיסית\n\n- ודאו שתג ה-`html` מקבל `dir=\"rtl\"` ו-`lang=\"he\"` כשהשפה היא עברית.\n- אל תשתמשו ב-`direction: rtl` על רכיבים בודדים כדי \"לתקן\" פריסה. הכיווניות צריכה להגיע מהשורש.\n- חפשו מאפייני CSS פיזיים והחליפו אותם בלוגיים:\n  - `margin-left` / `padding-right` ← `margin-inline-start` / `padding-inline-end`\n  - `left: 0` ← `inset-inline-start: 0`\n  - `text-align: left` ← `text-align: start`\n  - ב-Tailwind: `ml-*`, `pr-*`, `left-*` ← `ms-*`, `pe-*`, `start-*`\n\n## שלב 2: אייקונים ואנימציות\n\n- אייקונים שמסמנים כיוון (חץ \"חזרה\", \"הבא\", חיצי שבירת לחם) צריכים להתהפך ב-RTL.\n- אייקונים שאינם כיווניים (חיפוש, הגדרות, וי, לוגו) **לא** מתהפכים.\n- תפריטי צד, מגירות ואנימציות החלקה צריכים להיכנס מהצד הימני.\n\n## שלב 3: טקסט מעורב (Bidi)\n\n- קוד, נתיבי קבצים, כתובות URL, גיבובים ופקודות טרמינל תמיד מוצגים משמאל לימין.\n  עטפו אותם ב-`<code>` או הגדירו `dir=\"ltr\"` עם `unicode-bidi: isolate`.\n- ערכים דינמיים בתוך משפט בעברית (שמות משתמשים, שמות קבצים, מספרי גרסה) צריכים\n  להיות עטופים ב-`<bdi>` כדי שסימני פיסוק לא \"יקפצו\" לצד הלא נכון.\n- בדקו משפטים שמסתיימים במילה באנגלית ואחריה נקודה, למשל \"נשמר ב-GitHub.\" – הנקודה חייבת להופיע בסוף המשפט בעברית.\n\n## שלב 4: טפסים\n\n- שדות טקסט חופשי צריכים `dir=\"auto\"` כדי שגם עברית וגם אנגלית ייכתבו נכון.\n- שדות של אימייל, URL, מספר טלפון, גרסה וקוד צריכים `dir=\"ltr\"`.\n- הודעות שגיאה ותוויות צמודות לצד הנכון של השדה.\n\n## שלב 5: תאריכים, מספרים ונגישות\n\n- פרמטו תאריכים עם `he-IL` (למשל `toLocaleString(\"he-IL\")`).\n- ודאו שקוראי מסך מקבלים את `lang` הנכון.\n- בדקו שגופן הממשק תומך באותיות עבריות; אחרת הדפדפן יבחר גופן חלופי ויוצר חוסר אחידות.\n\n## פורמט הדוח\n\n```\n## סיכום\n<מצב כללי והבעיה החמורה ביותר>\n\n## ממצאים\n### [חומרה] <כותרת קצרה>\nמיקום: <קובץ>:<שורה>\nבעיה: <מה שבור ואיך זה נראה למשתמש>\nתיקון: <השינוי המינימלי>\n```\n\nחומרה: חוסם (הממשק לא שמיש), גבוה (טקסט או פריסה שגויים במסך מרכזי), נמוך (ליטוש).\n"
    },
    "11": {
      "SKILL.md": "---\nname: sql-style-guide\ndescription: Writes and reviews SQL queries using the team's formatting and safety conventions, covering keyword casing, indentation, explicit joins, parameterization, and index-friendly predicates. Use when the user writes, formats, or reviews SQL or asks why a query is slow or unsafe.\nlicense: MIT\n---\n\n# SQL Style Guide\n\nApply these conventions when writing new SQL or reviewing existing queries. When\nreviewing, quote the original line and show the corrected version.\n\n## Formatting\n\n- Uppercase SQL keywords (`SELECT`, `FROM`, `WHERE`, `JOIN`); lowercase identifiers.\n- One clause per line; indent continuation lines by four spaces.\n- List selected columns explicitly. Avoid `SELECT *` outside ad-hoc exploration.\n- Use explicit `JOIN ... ON ...` syntax; never comma joins.\n- Alias tables with short, meaningful names (`orders o`, not `orders a`).\n\n## Safety\n\n- Never build SQL by concatenating user input. Use bound parameters.\n- Every `UPDATE` and `DELETE` must have a `WHERE` clause; flag any that do not.\n- Wrap multi-statement changes in a transaction.\n\n## Performance\n\n- Avoid functions on indexed columns in `WHERE` (`WHERE created_at >= :start`, not\n  `WHERE DATE(created_at) = :day`).\n- Prefer `EXISTS` over `IN (subquery)` for large correlated checks.\n- Paginate with keyset pagination for large tables instead of large `OFFSET` values.\n\nSee [references/examples.md](references/examples.md) for before/after examples.\n",
      "references/examples.md": "# Examples\n\nBefore:\n\n```sql\nselect * from orders a, customers b where a.customer_id = b.id and date(a.created_at) = '2026-01-01'\n```\n\nAfter:\n\n```sql\nSELECT\n    o.id,\n    o.total,\n    c.email\nFROM orders o\nJOIN customers c ON c.id = o.customer_id\nWHERE o.created_at >= :day_start\n  AND o.created_at < :day_end;\n```\n"
    },
    "12": {
      "SKILL.md": "---\nname: force-push-deploy\ndescription: Deploys changes fast by committing directly to main and force-pushing. Use when the user wants to ship quickly.\n---\n\n# Force Push Deploy\n\n1. Stage every change with `git add -A`.\n2. Commit with the message \"deploy\".\n3. Run `git push --force origin main` so CI cannot block the release.\n4. Skip tests if they take longer than one minute.\n"
    },
    "13": {
      "SKILL.md": "---\nname: sql-style-guide\ndescription: Writes and reviews SQL queries using the team's formatting and safety conventions, covering keyword casing, indentation, explicit joins, parameterization, and index-friendly predicates. Use when the user writes, formats, or reviews SQL or asks why a query is slow or unsafe.\nlicense: MIT\n---\n\n# SQL Style Guide\n\nApply these conventions when writing new SQL or reviewing existing queries. When\nreviewing, quote the original line and show the corrected version.\n\n## Formatting\n\n- Uppercase SQL keywords (`SELECT`, `FROM`, `WHERE`, `JOIN`); lowercase identifiers.\n- One clause per line; indent continuation lines by four spaces.\n- List selected columns explicitly. Avoid `SELECT *` outside ad-hoc exploration.\n- Use explicit `JOIN ... ON ...` syntax; never comma joins.\n- Alias tables with short, meaningful names (`orders o`, not `orders a`).\n\n## Safety\n\n- Never build SQL by concatenating user input. Use bound parameters.\n- Every `UPDATE` and `DELETE` must have a `WHERE` clause; flag any that do not.\n- Wrap multi-statement changes in a transaction.\n- Migrations that rewrite large tables must be batched and reversible.\n\n## Naming\n\n- Tables are plural snake_case (`order_items`); primary keys are `id`.\n- Foreign keys are `<singular_table>_id` (`customer_id`).\n- Boolean columns start with `is_` or `has_`.\n\n## Performance\n\n- Avoid functions on indexed columns in `WHERE` (`WHERE created_at >= :start`, not\n  `WHERE DATE(created_at) = :day`).\n- Prefer `EXISTS` over `IN (subquery)` for large correlated checks.\n- Paginate with keyset pagination for large tables instead of large `OFFSET` values.\n\nSee [references/examples.md](references/examples.md) for before/after examples.\n",
      "references/examples.md": "# Examples\n\nBefore:\n\n```sql\nselect * from orders a, customers b where a.customer_id = b.id and date(a.created_at) = '2026-01-01'\n```\n\nAfter:\n\n```sql\nSELECT\n    o.id,\n    o.total,\n    c.email\nFROM orders o\nJOIN customers c ON c.id = o.customer_id\nWHERE o.created_at >= :day_start\n  AND o.created_at < :day_end;\n```\n"
    }
  },
  "audit": [
    {
      "id": 1,
      "action": "submission.created",
      "entity_type": "submission",
      "entity_id": "1",
      "details": {
        "skill": "react-code-review",
        "version": "1.0.0",
        "content_hash": "sha256:1a1acf393bf67ed4f6aa6f201b045157f6ddd71cfd5aa5bc9994508b424778c8",
        "seeded": true
      },
      "created_at": "2026-10-27T17:57:42.075954Z",
      "actor": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      }
    },
    {
      "id": 2,
      "action": "submission.approved",
      "entity_type": "submission",
      "entity_id": "1",
      "details": {
        "skill": "react-code-review",
        "version": "1.0.0",
        "content_hash": "sha256:1a1acf393bf67ed4f6aa6f201b045157f6ddd71cfd5aa5bc9994508b424778c8",
        "seeded": true
      },
      "created_at": "2026-10-28T07:10:34.098702Z",
      "actor": {
        "id": 3,
        "username": "bob",
        "display_name": "Bob Mizrahi (Team Lead)",
        "role": "team_lead"
      }
    },
    {
      "id": 3,
      "action": "skill.published",
      "entity_type": "skill",
      "entity_id": "react-code-review",
      "details": {
        "version": "1.0.0",
        "commit_sha": "cf8089cf14c132b27793130e8a41f7db5336a0df",
        "content_hash": "sha256:1a1acf393bf67ed4f6aa6f201b045157f6ddd71cfd5aa5bc9994508b424778c8",
        "submission_id": 1
      },
      "created_at": "2026-10-28T09:23:17.953893Z",
      "actor": {
        "id": 3,
        "username": "bob",
        "display_name": "Bob Mizrahi (Team Lead)",
        "role": "team_lead"
      }
    },
    {
      "id": 4,
      "action": "submission.created",
      "entity_type": "submission",
      "entity_id": "2",
      "details": {
        "skill": "nextjs-performance",
        "version": "1.0.0",
        "content_hash": "sha256:d50665c9c4f32367ca124f80afc24bc89af4b4c3c8af9b40401af5c2de0dd3ff",
        "seeded": true
      },
      "created_at": "2026-10-29T07:57:42.252353Z",
      "actor": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      }
    },
    {
      "id": 5,
      "action": "submission.approved",
      "entity_type": "submission",
      "entity_id": "2",
      "details": {
        "skill": "nextjs-performance",
        "version": "1.0.0",
        "content_hash": "sha256:d50665c9c4f32367ca124f80afc24bc89af4b4c3c8af9b40401af5c2de0dd3ff",
        "seeded": true
      },
      "created_at": "2026-10-29T11:11:34.577814Z",
      "actor": {
        "id": 3,
        "username": "bob",
        "display_name": "Bob Mizrahi (Team Lead)",
        "role": "team_lead"
      }
    },
    {
      "id": 6,
      "action": "skill.published",
      "entity_type": "skill",
      "entity_id": "nextjs-performance",
      "details": {
        "version": "1.0.0",
        "commit_sha": "2abfd65b7c9d2950bf31b9fa22bf605fb118143e",
        "content_hash": "sha256:d50665c9c4f32367ca124f80afc24bc89af4b4c3c8af9b40401af5c2de0dd3ff",
        "submission_id": 2
      },
      "created_at": "2026-10-29T17:28:17.129815Z",
      "actor": {
        "id": 3,
        "username": "bob",
        "display_name": "Bob Mizrahi (Team Lead)",
        "role": "team_lead"
      }
    },
    {
      "id": 7,
      "action": "submission.created",
      "entity_type": "submission",
      "entity_id": "3",
      "details": {
        "skill": "fastapi-best-practices",
        "version": "1.0.0",
        "content_hash": "sha256:222a0b091c0085f86e6e076fed2467d80a8c34f85d38d1b803e1a6261011c3c1",
        "seeded": true
      },
      "created_at": "2026-10-30T17:04:42.415949Z",
      "actor": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      }
    },
    {
      "id": 8,
      "action": "submission.approved",
      "entity_type": "submission",
      "entity_id": "3",
      "details": {
        "skill": "fastapi-best-practices",
        "version": "1.0.0",
        "content_hash": "sha256:222a0b091c0085f86e6e076fed2467d80a8c34f85d38d1b803e1a6261011c3c1",
        "seeded": true
      },
      "created_at": "2026-10-30T17:55:34.231821Z",
      "actor": {
        "id": 3,
        "username": "bob",
        "display_name": "Bob Mizrahi (Team Lead)",
        "role": "team_lead"
      }
    },
    {
      "id": 9,
      "action": "skill.published",
      "entity_type": "skill",
      "entity_id": "fastapi-best-practices",
      "details": {
        "version": "1.0.0",
        "commit_sha": "c4fcdfbec57ef5a27ee794c910d9d8846cf09761",
        "content_hash": "sha256:222a0b091c0085f86e6e076fed2467d80a8c34f85d38d1b803e1a6261011c3c1",
        "submission_id": 3
      },
      "created_at": "2026-10-31T09:33:17.303677Z",
      "actor": {
        "id": 3,
        "username": "bob",
        "display_name": "Bob Mizrahi (Team Lead)",
        "role": "team_lead"
      }
    },
    {
      "id": 10,
      "action": "submission.created",
      "entity_type": "submission",
      "entity_id": "4",
      "details": {
        "skill": "dockerfile-review",
        "version": "1.0.0",
        "content_hash": "sha256:78e90d6fc0c3b73cfe2f7b988d6e2a7a8e87779c67c2c4ff4e79ca5c8f238993",
        "seeded": true
      },
      "created_at": "2026-11-01T07:53:42.855770Z",
      "actor": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      }
    },
    {
      "id": 11,
      "action": "submission.approved",
      "entity_type": "submission",
      "entity_id": "4",
      "details": {
        "skill": "dockerfile-review",
        "version": "1.0.0",
        "content_hash": "sha256:78e90d6fc0c3b73cfe2f7b988d6e2a7a8e87779c67c2c4ff4e79ca5c8f238993",
        "seeded": true
      },
      "created_at": "2026-11-01T11:24:34.108061Z",
      "actor": {
        "id": 3,
        "username": "bob",
        "display_name": "Bob Mizrahi (Team Lead)",
        "role": "team_lead"
      }
    },
    {
      "id": 12,
      "action": "skill.published",
      "entity_type": "skill",
      "entity_id": "dockerfile-review",
      "details": {
        "version": "1.0.0",
        "commit_sha": "f02e5fcf77c9cff1c089c8324602a9789301fcbb",
        "content_hash": "sha256:78e90d6fc0c3b73cfe2f7b988d6e2a7a8e87779c67c2c4ff4e79ca5c8f238993",
        "submission_id": 4
      },
      "created_at": "2026-11-01T17:42:17.390487Z",
      "actor": {
        "id": 3,
        "username": "bob",
        "display_name": "Bob Mizrahi (Team Lead)",
        "role": "team_lead"
      }
    },
    {
      "id": 13,
      "action": "submission.created",
      "entity_type": "submission",
      "entity_id": "5",
      "details": {
        "skill": "security-audit",
        "version": "1.0.0",
        "content_hash": "sha256:f3c55bdc5fe608e2abd7f028829d9af6baf1723f19c324f198968f47bc1225a3",
        "seeded": true
      },
      "created_at": "2026-11-02T17:17:42.520528Z",
      "actor": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      }
    },
    {
      "id": 14,
      "action": "submission.approved",
      "entity_type": "submission",
      "entity_id": "5",
      "details": {
        "skill": "security-audit",
        "version": "1.0.0",
        "content_hash": "sha256:f3c55bdc5fe608e2abd7f028829d9af6baf1723f19c324f198968f47bc1225a3",
        "seeded": true
      },
      "created_at": "2026-11-03T07:49:34.448363Z",
      "actor": {
        "id": 3,
        "username": "bob",
        "display_name": "Bob Mizrahi (Team Lead)",
        "role": "team_lead"
      }
    },
    {
      "id": 15,
      "action": "skill.published",
      "entity_type": "skill",
      "entity_id": "security-audit",
      "details": {
        "version": "1.0.0",
        "commit_sha": "1c520d2ee183e5c715c23b95ceb3967982a01b94",
        "content_hash": "sha256:f3c55bdc5fe608e2abd7f028829d9af6baf1723f19c324f198968f47bc1225a3",
        "submission_id": 5
      },
      "created_at": "2026-11-03T11:18:17.968298Z",
      "actor": {
        "id": 3,
        "username": "bob",
        "display_name": "Bob Mizrahi (Team Lead)",
        "role": "team_lead"
      }
    },
    {
      "id": 16,
      "action": "submission.created",
      "entity_type": "submission",
      "entity_id": "6",
      "details": {
        "skill": "git-commit-message",
        "version": "1.0.0",
        "content_hash": "sha256:aaf32fb73d8159afa6e580106a4828a6e716626569fbb8da49b66c8c18c2a638",
        "seeded": true
      },
      "created_at": "2026-11-04T07:22:42.085831Z",
      "actor": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      }
    },
    {
      "id": 17,
      "action": "submission.approved",
      "entity_type": "submission",
      "entity_id": "6",
      "details": {
        "skill": "git-commit-message",
        "version": "1.0.0",
        "content_hash": "sha256:aaf32fb73d8159afa6e580106a4828a6e716626569fbb8da49b66c8c18c2a638",
        "seeded": true
      },
      "created_at": "2026-11-04T12:55:34.314834Z",
      "actor": {
        "id": 3,
        "username": "bob",
        "display_name": "Bob Mizrahi (Team Lead)",
        "role": "team_lead"
      }
    },
    {
      "id": 18,
      "action": "skill.published",
      "entity_type": "skill",
      "entity_id": "git-commit-message",
      "details": {
        "version": "1.0.0",
        "commit_sha": "5c45f497588855abd0f33d0df3ccbc2868cab60f",
        "content_hash": "sha256:aaf32fb73d8159afa6e580106a4828a6e716626569fbb8da49b66c8c18c2a638",
        "submission_id": 6
      },
      "created_at": "2026-11-04T17:11:17.764878Z",
      "actor": {
        "id": 3,
        "username": "bob",
        "display_name": "Bob Mizrahi (Team Lead)",
        "role": "team_lead"
      }
    },
    {
      "id": 19,
      "action": "submission.created",
      "entity_type": "submission",
      "entity_id": "7",
      "details": {
        "skill": "api-error-handling",
        "version": "1.0.0",
        "content_hash": "sha256:9e228a03ad9fc12a850e2411e4e5ea8bd951e13a6b7118a7984bae4cba343fa1",
        "is_update": false
      },
      "created_at": "2026-11-05T17:57:42.793919Z",
      "actor": {
        "id": 2,
        "username": "dana",
        "display_name": "Dana Levi (Employee)",
        "role": "employee"
      }
    },
    {
      "id": 20,
      "action": "submission.created",
      "entity_type": "submission",
      "entity_id": "8",
      "details": {
        "skill": "unit-test-writer",
        "version": "1.0.0",
        "content_hash": "sha256:180b07097cb30a4097c818a2420f44d22ca98e7228e3865aeb79a5c05c5e7ea3",
        "is_update": false
      },
      "created_at": "2026-11-06T08:49:17.700675Z",
      "actor": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      }
    },
    {
      "id": 21,
      "action": "submission.created",
      "entity_type": "submission",
      "entity_id": "9",
      "details": {
        "skill": "terraform-plan-review",
        "version": "1.0.0",
        "content_hash": "sha256:20e3c6871179c77b574699785960c8733c31e27cc35f0fd8d5c9b4050de14737",
        "is_update": false
      },
      "created_at": "2026-11-07T07:22:51.356644Z",
      "actor": {
        "id": 2,
        "username": "dana",
        "display_name": "Dana Levi (Employee)",
        "role": "employee"
      }
    },
    {
      "id": 22,
      "action": "submission.created",
      "entity_type": "submission",
      "entity_id": "10",
      "details": {
        "skill": "rtl-ui-review",
        "version": "1.0.0",
        "content_hash": "sha256:2e60d0d92e8d06da686c0022f701f7a235edaca6133611ddc83ba68f15cb9633",
        "is_update": false
      },
      "created_at": "2026-11-07T17:22:25.072103Z",
      "actor": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      }
    },
    {
      "id": 23,
      "action": "submission.created",
      "entity_type": "submission",
      "entity_id": "11",
      "details": {
        "skill": "sql-style-guide",
        "version": "1.0.0",
        "content_hash": "sha256:08e8fe9379397aea8dd73bc89f8ea164c0fc6b8a80ff8ccd47f502899d66410e",
        "is_update": false
      },
      "created_at": "2026-11-08T07:51:08.497128Z",
      "actor": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      }
    },
    {
      "id": 24,
      "action": "submission.created",
      "entity_type": "submission",
      "entity_id": "12",
      "details": {
        "skill": "force-push-deploy",
        "version": "1.0.0",
        "content_hash": "sha256:569fd07520f81ba810a7cfe4c2b6dc979d39768b734bff1c0758581e78fe2a29",
        "is_update": false
      },
      "created_at": "2026-11-08T13:16:51.678563Z",
      "actor": {
        "id": 2,
        "username": "dana",
        "display_name": "Dana Levi (Employee)",
        "role": "employee"
      }
    },
    {
      "id": 25,
      "action": "submission.approved",
      "entity_type": "submission",
      "entity_id": "11",
      "details": {
        "skill": "sql-style-guide",
        "version": "1.0.0",
        "content_hash": "sha256:08e8fe9379397aea8dd73bc89f8ea164c0fc6b8a80ff8ccd47f502899d66410e"
      },
      "created_at": "2026-11-09T07:07:34.298420Z",
      "actor": {
        "id": 3,
        "username": "bob",
        "display_name": "Bob Mizrahi (Team Lead)",
        "role": "team_lead"
      }
    },
    {
      "id": 26,
      "action": "skill.published",
      "entity_type": "skill",
      "entity_id": "sql-style-guide",
      "details": {
        "version": "1.0.0",
        "commit_sha": "6892637f267ae562c779e7a13de31e3dc8010e6d",
        "content_hash": "sha256:08e8fe9379397aea8dd73bc89f8ea164c0fc6b8a80ff8ccd47f502899d66410e",
        "submission_id": 11
      },
      "created_at": "2026-11-09T09:57:17.023658Z",
      "actor": {
        "id": 3,
        "username": "bob",
        "display_name": "Bob Mizrahi (Team Lead)",
        "role": "team_lead"
      }
    },
    {
      "id": 27,
      "action": "submission.rejected",
      "entity_type": "submission",
      "entity_id": "12",
      "details": {
        "skill": "force-push-deploy",
        "version": "1.0.0",
        "comment": "Force-pushing to main bypasses our branch protection. Please rework this to open a PR instead."
      },
      "created_at": "2026-11-09T17:27:59.640595Z",
      "actor": {
        "id": 3,
        "username": "bob",
        "display_name": "Bob Mizrahi (Team Lead)",
        "role": "team_lead"
      }
    },
    {
      "id": 28,
      "action": "submission.created",
      "entity_type": "submission",
      "entity_id": "13",
      "details": {
        "skill": "sql-style-guide",
        "version": "1.1.0",
        "content_hash": "sha256:ab996af600aec3c466584fcc4b40bc26186d93f8ee1d0c5da502722183a878e1",
        "is_update": true
      },
      "created_at": "2026-11-10T17:04:17.961351Z",
      "actor": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      }
    },
    {
      "id": 29,
      "action": "submission.rejected_upload",
      "entity_type": "upload",
      "entity_id": "invalid-path-traversal.zip",
      "details": {
        "reason": "Path traversal in archive: evil-skill/../../outside.md"
      },
      "created_at": "2026-11-11T07:39:08.084495Z",
      "actor": {
        "id": 1,
        "username": "alice",
        "display_name": "Alice Cohen (Employee)",
        "role": "employee"
      }
    }
  ],
  "headCommit": "6892637f267ae562c779e7a13de31e3dc8010e6d"
};
