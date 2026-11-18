import { DiffLine, diffText, Gap, toRows, toSplitRows } from './diff.utils';

const lines = (n: number, prefix = 'line') => Array.from({ length: n }, (_, i) => `${prefix} ${i + 1}`).join('\n') + '\n';

describe('diff', () => {
  it('finds additions, deletions and line numbers', () => {
    const d = diffText('a\nb\nc\n', 'a\nB\nc\nd\n');
    expect(d.additions).toBe(2);
    expect(d.deletions).toBe(1);
    expect(d.lines.map((l) => `${l.type}:${l.oldNo ?? '-'}:${l.newNo ?? '-'}:${l.text}`)).toEqual([
      'context:1:1:a',
      'del:2:-:b',
      'add:-:2:B',
      'context:3:3:c',
      'add:-:4:d',
    ]);
  });

  it('treats a new file as all additions', () => {
    const d = diffText(null, 'x\ny\n');
    expect(d.additions).toBe(2);
    expect(d.deletions).toBe(0);
  });

  it('highlights only the changed words of a modified line', () => {
    const d = diffText('Use UPPERCASE keywords here\n', 'Use lowercase keywords here\n');
    const add = d.lines.find((l) => l.type === 'add')!;
    expect(add.segments.filter((s) => s.changed).map((s) => s.text)).toEqual(['lowercase']);
  });

  it('collapses long unchanged runs into expandable gaps with hunk headers', () => {
    const before = lines(40);
    const after = before.replace('line 20\n', 'line twenty\n');
    const d = diffText(before, after);
    const rows = toRows(d.lines, new Set());
    const gaps = rows.filter((r): r is Gap => r.type === 'gap' && r.lines.length > 0);
    expect(gaps.length).toBe(2);
    expect(rows.filter((r) => r.type !== 'gap').length).toBe(8); // 3 + del + add + 3
    expect(gaps[0].header).toBe('@@ -17,7 +17,7 @@');

    const expanded = toRows(d.lines, new Set([gaps[0].id]));
    expect(expanded.filter((r) => r.type !== 'gap').length).toBe(8 + gaps[0].lines.length);
  });

  it('pairs deletions and additions side by side', () => {
    const rows = toRows(diffText('a\nb\n', 'a\nc\nd\n').lines, new Set());
    const pairs = toSplitRows(rows).filter((r) => r.type === 'pair');
    expect(pairs.map((p) => (p.type === 'pair' ? `${p.left.type}|${p.right.type}` : ''))).toEqual(['context|context', 'del|add', 'empty|add']);
  });

  it('keeps unchanged files as plain context', () => {
    const d = diffText('same\n', 'same\n');
    expect(toRows(d.lines, new Set()).every((r) => (r as DiffLine).type === 'context')).toBe(true);
  });
});
