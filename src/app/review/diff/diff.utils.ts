/**
 * Line diff for the review "Changes" tab: LCS line matching, Bitbucket-style hunks
 * with collapsible context, and intra-line (word) highlights for changed line pairs.
 */

export type LineType = 'context' | 'add' | 'del';

export interface Segment {
  text: string;
  /** Part of the line that actually changed (highlighted more strongly). */
  changed: boolean;
}

export interface DiffLine {
  type: LineType;
  oldNo: number | null;
  newNo: number | null;
  text: string;
  segments: Segment[];
}

/** A run of unchanged lines hidden between hunks; the reviewer can expand it. */
export interface Gap {
  type: 'gap';
  id: number;
  lines: DiffLine[];
  /** Hunk header for the block that follows, e.g. `@@ -12,7 +12,9 @@`. */
  header: string;
}

export type Row = DiffLine | Gap;

export interface SplitCell {
  no: number | null;
  type: LineType | 'empty';
  segments: Segment[];
}

export type SplitRow = { type: 'pair'; left: SplitCell; right: SplitCell } | Gap;

export interface FileDiff {
  lines: DiffLine[];
  additions: number;
  deletions: number;
}

/** Above this many line comparisons (old x new), fall back to "replace everything". */
const MAX_CELLS = 4_000_000;

export function splitLines(text: string | null): string[] {
  if (text == null || text === '') return [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

const plain = (text: string): Segment[] => [{ text, changed: false }];

export function diffText(oldText: string | null, newText: string | null): FileDiff {
  const a = splitLines(oldText);
  const b = splitLines(newText);
  const ops = lcsOps(a, b);
  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  for (const op of ops) {
    if (op === '=') lines.push({ type: 'context', oldNo: ++i, newNo: ++j, text: a[i - 1], segments: plain(a[i - 1]) });
    else if (op === '-') lines.push({ type: 'del', oldNo: ++i, newNo: null, text: a[i - 1], segments: plain(a[i - 1]) });
    else lines.push({ type: 'add', oldNo: null, newNo: ++j, text: b[j - 1], segments: plain(b[j - 1]) });
  }
  highlightPairs(lines);
  return {
    lines,
    additions: lines.filter((l) => l.type === 'add').length,
    deletions: lines.filter((l) => l.type === 'del').length,
  };
}

/** Edit script ('=' keep, '-' delete, '+' insert) from an LCS table; deletions come before insertions. */
function lcsOps(a: string[], b: string[]): ('=' | '-' | '+')[] {
  // Trim the common prefix/suffix first: cheap, and keeps the table small.
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  const A = a.slice(pre, a.length - suf);
  const B = b.slice(pre, b.length - suf);
  const n = A.length;
  const m = B.length;
  const mid: ('=' | '-' | '+')[] = [];

  if (n * m > MAX_CELLS) {
    mid.push(...Array<'-'>(n).fill('-'), ...Array<'+'>(m).fill('+'));
  } else {
    // dp[i][j] = LCS length of A[i..] and B[j..]
    const w = m + 1;
    const dp = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i * w + j] = A[i] === B[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) {
        mid.push('=');
        i++;
        j++;
      } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) {
        mid.push('-');
        i++;
      } else {
        mid.push('+');
        j++;
      }
    }
    while (i++ < n) mid.push('-');
    while (j++ < m) mid.push('+');
  }

  // Group each change block as "all deletions, then all insertions" (like git/Bitbucket).
  const grouped: ('=' | '-' | '+')[] = [];
  for (let k = 0; k < mid.length; ) {
    if (mid[k] === '=') {
      grouped.push('=');
      k++;
      continue;
    }
    let dels = 0;
    let adds = 0;
    while (k < mid.length && mid[k] !== '=') {
      if (mid[k++] === '-') dels++;
      else adds++;
    }
    grouped.push(...Array<'-'>(dels).fill('-'), ...Array<'+'>(adds).fill('+'));
  }
  return [...Array<'='>(pre).fill('='), ...grouped, ...Array<'='>(suf).fill('=')];
}

/** Pair the i-th deleted line with the i-th added line in each change block and mark the changed words. */
function highlightPairs(lines: DiffLine[]): void {
  for (let k = 0; k < lines.length; ) {
    if (lines[k].type === 'context') {
      k++;
      continue;
    }
    const dels: DiffLine[] = [];
    const adds: DiffLine[] = [];
    while (k < lines.length && lines[k].type === 'del') dels.push(lines[k++]);
    while (k < lines.length && lines[k].type === 'add') adds.push(lines[k++]);
    for (let p = 0; p < Math.min(dels.length, adds.length); p++) {
      const [o, n] = wordDiff(dels[p].text, adds[p].text);
      dels[p].segments = o;
      adds[p].segments = n;
    }
  }
}

/** Highlight only the differing middle part (by word tokens) if the lines are similar enough. */
function wordDiff(oldLine: string, newLine: string): [Segment[], Segment[]] {
  const tok = (s: string) => s.match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu) ?? [];
  const a = tok(oldLine);
  const b = tok(newLine);
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  const same = a.slice(0, pre).join('').length + a.slice(a.length - suf).join('').length;
  // Mostly-different lines: highlighting everything is just noise.
  if (same < Math.max(oldLine.length, newLine.length) * 0.3) return [plain(oldLine), plain(newLine)];
  const seg = (t: string[]): Segment[] =>
    [
      { text: t.slice(0, pre).join(''), changed: false },
      { text: t.slice(pre, t.length - suf).join(''), changed: true },
      { text: t.slice(t.length - suf).join(''), changed: false },
    ].filter((s) => s.text);
  return [seg(a), seg(b)];
}

/**
 * Unified rows: changed lines with `context` lines around them; longer unchanged
 * runs become expandable gaps (ids in `expanded` are shown in full).
 */
export function toRows(lines: DiffLine[], expanded: ReadonlySet<number>, context = 3): Row[] {
  const rows: Row[] = [];
  const changed = lines.map((l) => l.type !== 'context');
  if (!changed.some(Boolean)) return lines.slice();
  const keep = new Array<boolean>(lines.length).fill(false);
  changed.forEach((c, i) => {
    if (!c) return;
    for (let k = Math.max(0, i - context); k <= Math.min(lines.length - 1, i + context); k++) keep[k] = true;
  });
  let gapId = 0;
  for (let i = 0; i < lines.length; ) {
    if (keep[i]) {
      rows.push(lines[i++]);
      continue;
    }
    const start = i;
    while (i < lines.length && !keep[i]) i++;
    const hidden = lines.slice(start, i);
    const id = gapId++;
    if (expanded.has(id) || hidden.length <= 1) rows.push(...hidden);
    else rows.push({ type: 'gap', id, lines: hidden, header: i < lines.length ? hunkHeader(lines, keep, i) : '' });
  }
  // A leading block of changes still gets a hunk header, like git.
  if (keep[0]) rows.unshift({ type: 'gap', id: -1, lines: [], header: hunkHeader(lines, keep, 0) });
  return rows;
}

/** `@@ -o,ol +n,nl @@` for the visible block (run of kept lines) starting at index `from`. */
function hunkHeader(lines: DiffLine[], keep: boolean[], from: number): string {
  let to = from;
  while (to < lines.length && keep[to]) to++;
  const block = lines.slice(from, to);
  const olds = block.filter((l) => l.oldNo != null);
  const news = block.filter((l) => l.newNo != null);
  const before = lines.slice(0, from);
  const oStart = olds[0]?.oldNo ?? before.filter((l) => l.oldNo != null).length;
  const nStart = news[0]?.newNo ?? before.filter((l) => l.newNo != null).length;
  return `@@ -${oStart},${olds.length} +${nStart},${news.length} @@`;
}

/** Side-by-side rows built from unified rows: deletions on the left, additions on the right. */
export function toSplitRows(rows: Row[]): SplitRow[] {
  const out: SplitRow[] = [];
  const empty: SplitCell = { no: null, type: 'empty', segments: [] };
  for (let k = 0; k < rows.length; ) {
    const r = rows[k];
    if (r.type === 'gap') {
      out.push(r);
      k++;
    } else if (r.type === 'context') {
      out.push({ type: 'pair', left: { no: r.oldNo, type: 'context', segments: r.segments }, right: { no: r.newNo, type: 'context', segments: r.segments } });
      k++;
    } else {
      const dels: DiffLine[] = [];
      const adds: DiffLine[] = [];
      while (k < rows.length && rows[k].type === 'del') dels.push(rows[k++] as DiffLine);
      while (k < rows.length && rows[k].type === 'add') adds.push(rows[k++] as DiffLine);
      for (let p = 0; p < Math.max(dels.length, adds.length); p++) {
        const d = dels[p];
        const a = adds[p];
        out.push({
          type: 'pair',
          left: d ? { no: d.oldNo, type: 'del', segments: d.segments } : empty,
          right: a ? { no: a.newNo, type: 'add', segments: a.segments } : empty,
        });
      }
    }
  }
  return out;
}
