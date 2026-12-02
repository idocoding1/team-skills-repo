import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { MarkdownComponent } from './markdown.component';

/** SKILL.md is written by any team member and shown to leads while they review it: it must not run code. */
function render(source: string): HTMLElement {
  const fixture = TestBed.createComponent(MarkdownComponent);
  fixture.componentRef.setInput('source', source);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('MarkdownComponent (XSS)', () => {
  const attacks = [
    '<script>window.__pwned = 1</script>',
    '<img src=x onerror="window.__pwned = 1">',
    '[click](javascript:window.__pwned=1)',
    '<a href="javascript:alert(1)">x</a>',
    '<svg><script>alert(1)</script></svg>',
    '<iframe src="https://evil.example"></iframe>',
    '<div style="background:url(javascript:alert(1))" onmouseover="alert(1)">x</div>',
    '<form action="https://evil.example"><input name=t></form>',
    '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>',
  ];

  for (const a of attacks) {
    it(`neutralises ${a.slice(0, 40)}`, () => {
      const el = render(`# Skill\n\n${a}\n`);
      expect(el.querySelector('script, iframe, form, object, embed')).toBeNull();
      for (const node of Array.from(el.querySelectorAll('*'))) {
        for (const attr of Array.from(node.attributes)) {
          expect(attr.name.startsWith('on'), `${node.tagName} ${attr.name}`).toBe(false);
          expect(/^\s*javascript:/i.test(attr.value), `${node.tagName} ${attr.name}`).toBe(false);
        }
      }
      expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
    });
  }

  it('still renders normal Markdown', () => {
    const el = render('# Title\n\n**bold** and `code`\n\n- item\n\n[docs](https://example.com)');
    expect(el.querySelector('h1')?.textContent).toBe('Title');
    expect(el.querySelector('strong')).not.toBeNull();
    expect(el.querySelector('a')?.getAttribute('href')).toBe('https://example.com');
  });
});
