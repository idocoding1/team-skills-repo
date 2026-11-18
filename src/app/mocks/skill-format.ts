import { Client, Compatibility, ValidationCheck } from '../core/models';

const NAME_MAX = 64;

const DESCRIPTION_MAX = 1024;

const RECOMMENDED_MAX_LINES = 500;

const ALLOWED_FIELDS = new Set(['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools']);

const EXECUTABLE_SUFFIXES = ['.py', '.sh', '.js', '.ts', '.mjs', '.cjs', '.ps1', '.rb', '.bash'];

const CLIENT_LABELS: Record<Client, string> = { claude: 'Claude Code', codex: 'Codex' };

const CLIENT_SPECIFIC_PATTERNS: [string, RegExp][] = [
  ['mentions Claude / Claude Code by name', /\bClaude(?: Code)?\b/],
  ['mentions Codex by name', /\bCodex\b/],
  ['references CLAUDE.md', /CLAUDE\.md/],
  ['references AGENTS.md', /AGENTS\.md/],
  ['uses $ARGUMENTS placeholder', /\$ARGUMENTS/],
  ['uses client environment variables', /\$\{?(CLAUDE|CODEX)_[A-Z_]+/],
  ['references a client config directory', /(~|\.)\/?\.(claude|codex|agents)\//],
];

export const isValidSkillName = (name: string): boolean =>
  name.length > 0 && name.length <= NAME_MAX && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(name);

type Yaml = string | string[] | Record<string, string> | null;

/** Tiny YAML subset: top-level scalars, block scalars (| >), simple lists and one-level maps. */
function parseYaml(raw: string): Record<string, Yaml> {
  const out: Record<string, Yaml> = {};
  const lines = raw.split(/\r?\n/);
  const unquote = (v: string) => v.trim().replace(/^(['"])([\s\S]*)\1$/, '$2');
  for (let i = 0; i < lines.length; i++) {
    const m = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(lines[i]);
    if (!m) {
      if (lines[i].trim() && !lines[i].startsWith(' ') && !lines[i].trim().startsWith('#')) {
        throw new Error(`Frontmatter is not valid YAML: cannot parse line ${i + 1}`);
      }
      continue;
    }
    const [, key, rest] = m;
    const block: string[] = [];
    while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || lines[i + 1].trim() === '')) block.push(lines[++i]);
    const nested = block.filter((l) => l.trim());
    if (/^[|>]/.test(rest)) {
      const text = nested.map((l) => l.trim());
      out[key] = rest.startsWith('|') ? text.join('\n') : text.join(' ');
    } else if (rest.trim()) {
      const v = rest.trim();
      out[key] = v.startsWith('[') ? v.slice(1, -1).split(',').map(unquote).filter(Boolean) : unquote(v);
    } else if (nested.length && nested.every((l) => l.trim().startsWith('- '))) {
      out[key] = nested.map((l) => unquote(l.trim().slice(2)));
    } else if (nested.length) {
      out[key] = Object.fromEntries(nested.map((l) => l.trim().split(/:\s*/, 2)).map(([k, v]) => [k, unquote(v ?? '')]));
    } else {
      out[key] = null;
    }
  }
  return out;
}

export function splitFrontmatter(text: string): { fm: Record<string, Yaml>; body: string } {
  if (text.startsWith('﻿')) text = text.slice(1);
  const lines = text.split(/(?<=\n)/);
  if (!lines.length || lines[0].trim() !== '---') {
    throw new Error("SKILL.md must start with a '---' YAML frontmatter block");
  }
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
  if (end < 0) throw new Error("YAML frontmatter is not closed with '---'");
  const raw = lines.slice(1, end).join('');
  const fm = parseYaml(raw);
  if (!Object.keys(fm).length) throw new Error('Frontmatter must be a YAML mapping');
  return { fm, body: lines.slice(end + 1).join('') };
}

export interface SkillValidation {
  checks: ValidationCheck[];
  ok: boolean;
  name: string | null;
  description: string | null;
  fm: Record<string, Yaml>;
  body: string;
}

/** Validate a skill given its files (paths relative to the skill root). */
export function validateSkillFiles(files: Record<string, string>, dirName: string | null): SkillValidation {
  const checks: ValidationCheck[] = [];
  const add = (id: string, level: ValidationCheck['level'], message: string) => checks.push({ id, level, message });
  const res = (): SkillValidation => ({ checks, ok: !checks.some((c) => c.level === 'fail'), name, description, fm, body });
  let name: string | null = null;
  let description: string | null = null;
  let fm: Record<string, Yaml> = {};
  let body = '';

  const text = files['SKILL.md'];
  if (text === undefined) {
    add('skill_md.present', 'fail', 'SKILL.md is missing at the skill root');
    return res();
  }
  add('skill_md.present', 'pass', 'SKILL.md found at the skill root');

  try {
    ({ fm, body } = splitFrontmatter(text));
  } catch (e) {
    add('frontmatter.parse', 'fail', (e as Error).message);
    return res();
  }
  add('frontmatter.parse', 'pass', 'YAML frontmatter parsed');

  const unknown = Object.keys(fm).filter((k) => !ALLOWED_FIELDS.has(k)).sort();
  if (unknown.length) {
    add(
      'frontmatter.fields',
      'fail',
      `Unsupported frontmatter field(s): ${unknown.join(', ')}. Put extra data under 'metadata' or in the marketplace metadata, not in SKILL.md.`,
    );
  } else {
    add('frontmatter.fields', 'pass', 'Only spec-defined frontmatter fields are used');
  }

  const n = fm['name'];
  if (n == null || n === '') add('name.present', 'fail', "Required field 'name' is missing");
  else if (typeof n !== 'string') add('name.type', 'fail', "'name' must be a string");
  else {
    name = n;
    const problems: string[] = [];
    if (n.length > NAME_MAX) problems.push(`longer than ${NAME_MAX} characters`);
    if (n !== n.toLowerCase()) problems.push('contains uppercase letters');
    if (n.startsWith('-') || n.endsWith('-')) problems.push('starts or ends with a hyphen');
    if (n.includes('--')) problems.push('contains consecutive hyphens');
    if (!/^[a-z0-9-]+$/.test(n.toLowerCase())) problems.push("contains characters other than a-z, 0-9 and '-'");
    if (problems.length) add('name.format', 'fail', `Invalid name '${n}': ${problems.join('; ')}`);
    else add('name.format', 'pass', `Name '${n}' follows the naming rules`);
    if (dirName !== null) {
      if (n !== dirName) add('name.matches_dir', 'fail', `Name '${n}' must match its directory name '${dirName}'`);
      else add('name.matches_dir', 'pass', 'Name matches the skill directory');
    }
  }

  const d = fm['description'];
  if (d == null || (typeof d === 'string' && !d.trim())) {
    add('description.present', 'fail', "Required field 'description' is missing or empty");
  } else if (typeof d !== 'string') add('description.type', 'fail', "'description' must be a string");
  else if (d.length > DESCRIPTION_MAX) add('description.length', 'fail', `'description' exceeds ${DESCRIPTION_MAX} characters`);
  else {
    description = d.trim();
    add('description.length', 'pass', `Description length OK (${d.length} chars)`);
    const lowered = d.toLowerCase();
    const saysWhen = ['use when', 'when the user', 'השתמש', 'כאשר', 'כש'].some((k) => lowered.includes(k));
    if (d.length < 40 || !saysWhen) {
      add('description.quality', 'warn', "Description should say what the skill does AND when to use it ('Use when ...')");
    }
  }

  if (!body.trim()) add('body.present', 'fail', 'SKILL.md has no Markdown instructions after the frontmatter');
  else {
    const lines = text.split(/\r?\n/).length - (text.endsWith('\n') ? 1 : 0);
    if (lines > RECOMMENDED_MAX_LINES) {
      add('body.length', 'warn', `SKILL.md has ${lines} lines; the spec recommends under ${RECOMMENDED_MAX_LINES}`);
    } else add('body.length', 'pass', `SKILL.md length OK (${lines} lines)`);
  }
  return res();
}

export function analyzeCompatibility(
  paths: string[],
  fm: Record<string, Yaml>,
  body: string,
  declared: Client[],
): Compatibility {
  const notes: string[] = [];
  const hasScripts = paths.some(
    (p) => p !== 'SKILL.md' && (p.startsWith('scripts/') || EXECUTABLE_SUFFIXES.some((s) => p.endsWith(s))),
  );
  if (hasScripts) notes.push('Contains scripts: execution behaviour must be verified per client');
  for (const [label, re] of CLIENT_SPECIFIC_PATTERNS) if (re.test(body)) notes.push(`Instructions ${label}`);
  if ('allowed-tools' in fm) notes.push("Uses experimental 'allowed-tools' field; support varies by client");

  const portable = !hasScripts && !notes.length;
  const clients = Object.fromEntries(
    (['claude', 'codex'] as Client[]).map((c) => [
      c,
      {
        label: CLIENT_LABELS[c],
        status: !declared.includes(c) ? 'not_declared' : portable ? 'verified_static' : 'needs_manual_check',
      },
    ]),
  );
  return {
    instruction_only: !hasScripts,
    client_specific_free: !notes.some((n) => n.startsWith('Instructions')),
    portable,
    notes,
    clients,
    checks_performed: [
      'SKILL.md validates against the Agent Skills specification',
      'No scripts or executable files (instruction-only)',
      'No client-specific names, files, placeholders or config paths in instructions',
      'No experimental frontmatter fields with client-dependent support',
    ],
  };
}
