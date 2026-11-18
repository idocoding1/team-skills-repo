import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { I18nService } from '../../core/i18n.service';
import { TabsComponent } from './tabs.component';

@Component({
  imports: [TabsComponent],
  template: `<app-tabs [tabs]="tabs" [(active)]="active" />`,
})
class Host {
  readonly tabs = [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
    { id: 'c', label: 'C' },
  ];
  readonly active = signal('a');
}

function press(el: HTMLElement, key: string) {
  el.querySelector('[role=tablist]')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
}

describe('Tabs', () => {
  beforeEach(() => localStorage.clear());

  it('marks the active tab and switches on click', async () => {
    const f = TestBed.createComponent(Host);
    await f.whenStable();
    const buttons = f.nativeElement.querySelectorAll('[role=tab]') as NodeListOf<HTMLButtonElement>;
    expect(buttons[0].getAttribute('aria-selected')).toBe('true');
    buttons[2].click();
    await f.whenStable();
    expect(f.componentInstance.active()).toBe('c');
  });

  it('arrow keys follow the reading direction', async () => {
    const f = TestBed.createComponent(Host);
    await f.whenStable();
    press(f.nativeElement, 'ArrowRight');
    expect(f.componentInstance.active()).toBe('b');

    TestBed.inject(I18nService).setLocale('he');
    press(f.nativeElement, 'ArrowLeft'); // RTL: left = next
    expect(f.componentInstance.active()).toBe('c');
    press(f.nativeElement, 'ArrowLeft'); // wraps around
    expect(f.componentInstance.active()).toBe('a');
  });
});
