import { Component, inject, input } from '@angular/core';
import { I18nService } from '../../core/i18n.service';

export const CLIENT_LABEL: Record<string, string> = { claude: 'Claude Code', codex: 'Codex' };

@Component({
  selector: 'app-client-badges',
  templateUrl: './client-badges.component.html',
})
export class ClientBadgesComponent {
  protected readonly i18n = inject(I18nService);
  readonly clients = input.required<string[]>();
  readonly status = input<Record<string, string>>();
  protected label(c: string) {
    return CLIENT_LABEL[c] ?? c;
  }
}
