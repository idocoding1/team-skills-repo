import { Component, inject, input, signal } from '@angular/core';
import { I18nService } from '../../core/i18n.service';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-copy-block',
  imports: [IconComponent],
  templateUrl: './copy-block.component.html',
})
export class CopyBlockComponent {
  protected readonly i18n = inject(I18nService);
  readonly cmd = input.required<string>();
  protected readonly copied = signal(false);
  protected copy(): void {
    navigator.clipboard?.writeText(this.cmd()).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1500);
    });
  }
}
