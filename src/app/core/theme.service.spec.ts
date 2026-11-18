import { TestBed } from '@angular/core/testing';
import { THEME_KEY, ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    TestBed.resetTestingModule();
  });

  it('defaults to following the system', () => {
    expect(TestBed.inject(ThemeService).mode()).toBe('system');
  });

  it('applies and remembers a manual choice', () => {
    const theme = TestBed.inject(ThemeService);
    theme.setMode('dark');
    TestBed.tick();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');

    theme.toggle();
    TestBed.tick();
    expect(theme.mode()).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
