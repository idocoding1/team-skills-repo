import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { contentDir } from '../../core/i18n.service';

/** Renders SKILL.md (sanitized). Direction follows the content: Hebrew skills render RTL in any UI language. */
@Component({
  selector: 'app-markdown',
  template: `<div class="prose-skill" [dir]="direction()" [innerHTML]="html()"></div>`,
})
export class MarkdownComponent {
  private readonly sanitizer = inject(DomSanitizer);
  readonly source = input.required<string>();
  protected readonly direction = computed(() => contentDir(this.source()));
  protected readonly html = computed(() => {
    const raw = marked.parse(this.source(), { async: false, gfm: true });
    // DOMPurify removes scripts, event handlers and javascript: URLs from user-submitted Markdown.
    // Forms and inputs are removed too, so a skill cannot show a fake sign-in form to a reviewer.
    const clean = DOMPurify.sanitize(raw, {
      FORBID_TAGS: ['form', 'input', 'button', 'textarea', 'select', 'style'],
      FORBID_ATTR: ['style', 'formaction'],
    });
    return this.sanitizer.bypassSecurityTrustHtml(clean);
  });
}
