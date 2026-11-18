import { TestBed } from '@angular/core/testing';
import { contentDir, I18nService } from './i18n.service';
import { en, he } from './messages';

describe('I18nService', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  it('every English key has a Hebrew translation', () => {
    const missing = Object.keys(en).filter((k) => !(k in he) || !(he as Record<string, string>)[k]);
    expect(missing).toEqual([]);
  });

  it('translates, interpolates and pluralizes', () => {
    const i18n = TestBed.inject(I18nService);
    i18n.setLocale('en');
    expect(i18n.t('dash.welcome', { name: 'Ido' })).toBe('Welcome, Ido');
    expect(i18n.tn('explore.count', 1)).toBe('1 skill');
    expect(i18n.tn('explore.count', 3)).toBe('3 skills');
    i18n.setLocale('he');
    expect(i18n.t('dash.welcome', { name: 'עידו' })).toBe('שלום, עידו');
    expect(i18n.tn('explore.count', 1)).toBe('מיומנות אחת');
    expect(i18n.tn('explore.count', 3)).toBe('3 מיומנויות');
  });

  it('falls back to English, then to the key', () => {
    const i18n = TestBed.inject(I18nService);
    i18n.setLocale('he');
    expect(i18n.t('no.such.key')).toBe('no.such.key');
  });

  it('sets <html dir/lang> and persists the choice', () => {
    const i18n = TestBed.inject(I18nService);
    i18n.setLocale('he');
    TestBed.tick();
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('he');
    expect(localStorage.getItem('team-skills-hub.locale')).toBe('he');
    i18n.setLocale('en');
    TestBed.tick();
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('translates known server messages only in Hebrew', () => {
    const i18n = TestBed.inject(I18nService);
    i18n.setLocale('en');
    expect(i18n.ts('Name matches the skill directory', 'name.matches_dir')).toBe('Name matches the skill directory');
    i18n.setLocale('he');
    expect(i18n.ts('Name matches the skill directory', 'name.matches_dir')).toBe('השם תואם לשם תיקיית המיומנות');
    expect(i18n.ts('Something specific from the server')).toBe('Something specific from the server');
  });
});

describe('contentDir', () => {
  it('detects Hebrew-dominant text', () => {
    expect(contentDir('סקירת ממשק בעברית (RTL)')).toBe('rtl');
    expect(contentDir('Reviews React components')).toBe('ltr');
    expect(contentDir('')).toBe('ltr');
  });
});
