import { describe, expect, it } from 'vitest';
import {
  getLanguageMeta,
  getTranslation,
  SUPPORTED_LANGUAGES,
} from './translations';
import { PageId } from '../types/assistant';

const ALL_PAGES: PageId[] = [
  'overview',
  'assistant',
  'healthcare',
  'agriculture',
  'education',
  'emergency',
  'traffic',
  'civic',
  'news',
  'multilingual',
  'verification',
  'evaluation',
  'performance',
  'reports',
  'settings',
];

describe('JANSETU AI 16-Language i18n System', () => {
  it('exposes exactly 16 supported languages with unique codes and speech locales', () => {
    expect(SUPPORTED_LANGUAGES).toHaveLength(16);
    const codes = new Set(SUPPORTED_LANGUAGES.map((l) => l.code));
    expect(codes.size).toBe(16);
    for (const lang of SUPPORTED_LANGUAGES) {
      expect(lang.nativeName.length).toBeGreaterThan(0);
      expect(lang.speechLang.length).toBeGreaterThan(0);
    }
  });

  it('configures Urdu (ur) for right-to-left (RTL) layout and LTR for all others', () => {
    expect(getLanguageMeta('ur').dir).toBe('rtl');
    for (const lang of SUPPORTED_LANGUAGES.filter((l) => l.code !== 'ur')) {
      expect(lang.dir).toBe('ltr');
    }
  });

  it('provides localized or fallback navigation labels for all 15 dashboard pages across every language', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const bundle = getTranslation(lang.code);
      expect(bundle.tagline.length).toBeGreaterThan(0);
      for (const pageId of ALL_PAGES) {
        expect(bundle.nav[pageId]).toBeTruthy();
      }
      expect(bundle.common.notIndependentlyVerified).toBeTruthy();
    }
  });
});
