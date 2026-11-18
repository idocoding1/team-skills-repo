import { Component, ElementRef, inject, input, model } from '@angular/core';
import { I18nService } from '../../core/i18n.service';
import { IconComponent, IconName } from '../icon/icon.component';

export interface TabDef {
  id: string;
  label: string;
  icon?: IconName;
  badge?: string | number | null;
}

/**
 * Accessible tab list (WAI-ARIA tabs pattern). Arrow keys follow the reading
 * direction, so in RTL "ArrowLeft" moves to the next tab. Panels are rendered
 * by the parent with `@switch (active())`.
 */
@Component({
  selector: 'app-tabs',
  imports: [IconComponent],
  templateUrl: './tabs.component.html',
})
export class TabsComponent {
  private readonly i18n = inject(I18nService);
  private readonly el: ElementRef<HTMLElement> = inject(ElementRef);
  readonly tabs = input.required<TabDef[]>();
  readonly active = model.required<string>();

  protected onKey(e: KeyboardEvent): void {
    const ids = this.tabs().map((t) => t.id);
    const i = ids.indexOf(this.active());
    const rtl = this.i18n.dir() === 'rtl';
    let next = i;
    if (e.key === 'ArrowRight') next = rtl ? i - 1 : i + 1;
    else if (e.key === 'ArrowLeft') next = rtl ? i + 1 : i - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = ids.length - 1;
    else return;
    e.preventDefault();
    next = (next + ids.length) % ids.length;
    this.active.set(ids[next]);
    queueMicrotask(() => this.el.nativeElement.querySelector<HTMLElement>(`#tab-${ids[next]}`)?.focus());
  }
}
