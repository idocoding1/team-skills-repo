import { Component, computed, inject, input } from '@angular/core';
import { API_URL } from '../../core/config';
import { I18nService } from '../../core/i18n.service';
import { CopyBlockComponent } from '../../shared/copy-block/copy-block.component';

@Component({
  selector: 'app-install-instructions',
  imports: [CopyBlockComponent],
  templateUrl: './install-instructions.component.html',
})
export class InstallInstructionsComponent {
  protected readonly i18n = inject(I18nService);
  readonly name = input.required<string>();
  readonly clients = input.required<string[]>();
  protected readonly apiUrl = API_URL || location.origin;
  protected readonly dryRun = computed(
    () => `team-skills install ${this.name()} --client both --dry-run   # ${this.i18n.t('install.previewOnly')}`,
  );
}
