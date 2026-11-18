import { Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../core/i18n.service';
import { Compatibility } from '../../core/models';

@Component({
  selector: 'app-compat-panel',
  templateUrl: './compat-panel.component.html',
})
export class CompatPanelComponent {
  protected readonly i18n = inject(I18nService);
  readonly compat = input.required<Compatibility>();
  protected readonly clients = computed(() =>
    Object.entries(this.compat().clients).map(([key, v]) => ({ key, ...v })),
  );
}
