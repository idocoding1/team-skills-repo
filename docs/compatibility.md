# Claude Code and Codex compatibility

Both clients read Agent Skills (a folder containing `SKILL.md`) from their own skills
directories:

| Client | Global | Project |
|---|---|---|
| Claude Code | `~/.claude/skills/<name>/` | `.claude/skills/<name>/` |
| Codex | `~/.agents/skills/<name>/` | `.agents/skills/<name>/` |

The installer writes the identical, hash-verified folder to each location.

## What the marketplace checks

A `SKILL.md` that parses is **not** treated as proof that a skill works in both clients.
For every submission the backend (`backend/app/services/compatibility.py`) records:

1. `SKILL.md` validates against the Agent Skills specification.
2. **Instruction-only**: no `scripts/` folder and no executable files. Script execution
   (interpreters, permissions, sandboxing) differs between clients and environments.
3. **No client-specific instructions**: the body does not mention Claude / Claude Code or
   Codex by name, `CLAUDE.md`, `AGENTS.md`, `$ARGUMENTS`, client environment variables, or
   client config directories (`.claude/`, `.codex/`, `.agents/`).
4. **No experimental fields** whose support varies by client (`allowed-tools`).

Per declared client the result is:

| Status | Meaning |
|---|---|
| `verified_static` | Declared, and all static checks above passed |
| `needs_manual_check` | Declared, but at least one check flagged something; a reviewer should test it in that client |
| `not_declared` | The author did not claim support for this client |

The UI shows these as "Portable · static checks passed", "Declared · needs manual check"
and "Not declared". The CLI refuses to install a skill for a client the author did not
declare.

## The six seeded skills

All six are instruction-only Markdown with no client-specific wording, tool names, slash
commands or placeholders. They give generic instructions ("look at the staged diff",
"read the surrounding files") that any coding agent can follow with its own tools. They pass
all four checks for both clients; `backend/tests/test_seed_and_migrations.py` and
`tests/test_skill_format.py::test_seed_skills_are_valid_and_portable` enforce this.

These are static checks. They are not runtime tests inside each client. Before relying on a
skill with scripts or client-specific features, test it in each client.
