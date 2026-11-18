import { computed, effect, Service, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark' | 'system';

export const THEME_KEY = 'team-skills-hub.theme';

function storedMode(): ThemeMode {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch {
    /* storage unavailable */
  }
  return 'system';
}

@Service()
export class ThemeService {
  private readonly media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  private readonly systemDark = signal(this.media?.matches ?? false);

  readonly mode = signal<ThemeMode>(storedMode());
  /** The theme actually shown. */
  readonly resolved = computed<'light' | 'dark'>(() =>
    this.mode() === 'system' ? (this.systemDark() ? 'dark' : 'light') : (this.mode() as 'light' | 'dark'),
  );
  readonly isDark = computed(() => this.resolved() === 'dark');

  constructor() {
    this.media?.addEventListener('change', (e) => this.systemDark.set(e.matches));
    effect(() => {
      const dark = this.isDark();
      const root = document.documentElement;
      root.classList.toggle('dark', dark);
      root.style.colorScheme = dark ? 'dark' : 'light';
    });
  }

  setMode(mode: ThemeMode): void {
    try {
      localStorage.setItem(THEME_KEY, mode);
    } catch {
      /* ignore */
    }
    this.mode.set(mode);
  }

  /** Top-bar button: switch to the opposite of what is shown now. */
  toggle(): void {
    this.setMode(this.isDark() ? 'light' : 'dark');
  }
}
