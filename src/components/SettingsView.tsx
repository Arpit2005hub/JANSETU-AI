import React, { useId } from 'react';
import { Globe2, Moon, Shield, Sun, UserCheck } from 'lucide-react';
import { User } from 'firebase/auth';
import {
  getLanguageMeta,
  getTranslation,
  SUPPORTED_LANGUAGES,
} from '../i18n/translations';
import { LanguageCode } from '../types/assistant';

interface SettingsViewProps {
  language: LanguageCode;
  theme: 'light' | 'dark';
  selectedModel: string;
  selectedPromptVersion: string;
  user: User | null;
  geminiConfigured: boolean | null;
  onChangeLanguage: (lang: LanguageCode) => void;
  onChangeTheme: (theme: 'light' | 'dark') => void;
  onChangeModel: (model: string) => void;
  onChangePromptVersion: (ver: string) => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  language,
  theme,
  selectedModel,
  selectedPromptVersion,
  user,
  geminiConfigured,
  onChangeLanguage,
  onChangeTheme,
  onChangeModel,
  onChangePromptVersion,
  onSignIn,
  onSignOut,
}) => {
  const t = getTranslation(language);
  const langMeta = getLanguageMeta(language);
  const langSelectId = useId();
  const modelSelectId = useId();
  const promptSelectId = useId();

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-5">
        <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            {t.nav.settings}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Configure global language (with Urdu RTL layout), visual theme, Gemini inference model, and cloud profile persistence.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
          {/* Language & RTL Setting */}
          <div className="p-4 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 space-y-3">
            <label
              htmlFor={langSelectId}
              className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100"
            >
              <Globe2 className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Global Platform Language (16 Supported)</span>
            </label>
            <select
              id={langSelectId}
              aria-label="Global dashboard language"
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name} — {l.nativeName} ({l.dir.toUpperCase()})
                </option>
              ))}
            </select>
            <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
              Active Layout Direction: {langMeta.dir.toUpperCase()} · Speech Locale: {langMeta.speechLang}
            </div>
          </div>

          {/* Theme Switcher */}
          <div className="p-4 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 space-y-3">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              {theme === 'dark' ? (
                <Moon className="w-4 h-4 text-indigo-400" aria-hidden="true" />
              ) : (
                <Sun className="w-4 h-4 text-amber-600" aria-hidden="true" />
              )}
              <span>Appearance & Accessibility Theme</span>
            </div>
            <div className="flex gap-2" role="group" aria-label="Appearance theme">
              <button
                type="button"
                aria-pressed={theme === 'light'}
                onClick={() => onChangeTheme('light')}
                className={`flex-1 py-2 px-3 rounded-md border font-medium inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  theme === 'light'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                }`}
              >
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                {t.common.themeLight}
              </button>
              <button
                type="button"
                aria-pressed={theme === 'dark'}
                onClick={() => onChangeTheme('dark')}
                className={`flex-1 py-2 px-3 rounded-md border font-medium inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  theme === 'dark'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                }`}
              >
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                {t.common.themeDark}
              </button>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Persisted across sessions and synced to Firestore when signed in.
            </div>
          </div>

          {/* Gemini AI Engine Configuration */}
          <div className="p-4 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 space-y-3">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <Shield className="w-4 h-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
              <span>Gemini AI Engine & Prompt Version</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor={modelSelectId}
                  className="block text-[11px] text-slate-600 dark:text-slate-300 mb-1"
                >
                  Target Model
                </label>
                <select
                  id={modelSelectId}
                  value={selectedModel}
                  onChange={(e) => onChangeModel(e.target.value)}
                  className="w-full px-2.5 py-2 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                  <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor={promptSelectId}
                  className="block text-[11px] text-slate-600 dark:text-slate-300 mb-1"
                >
                  Prompt Version
                </label>
                <select
                  id={promptSelectId}
                  value={selectedPromptVersion}
                  onChange={(e) => onChangePromptVersion(e.target.value)}
                  className="w-full px-2.5 py-2 font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <option value="v1.1-high-recall">v1.1-high-recall</option>
                  <option value="v1.0-strict">v1.0-strict</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5 text-[11px] font-mono">
              <div className={geminiConfigured ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-amber-700 dark:text-amber-400 font-semibold'}>
                AI Status: {geminiConfigured ? 'AI Integration Active' : 'AI Integration Pending (Demo Mode)'}
              </div>
              <div className="text-slate-600 dark:text-slate-400 font-sans">
                {geminiConfigured
                  ? 'GEMINI_API_KEY is configured exclusively on the backend server.'
                  : 'Running cleanly without GEMINI_API_KEY using clearly labelled demo samples. Gemini API integration can be enabled later by setting GEMINI_API_KEY in backend environment variables (Render / Secrets).'}
              </div>
            </div>
          </div>

          {/* Cloud Profile & Optional Database Status */}
          <div className="p-4 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 space-y-3">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>User Account & Optional Cloud Storage</span>
            </div>
            <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
              Supabase: Not Required (Browser & Express work standalone)
            </div>
            {user ? (
              <div className="space-y-2">
                <div className="text-slate-800 dark:text-slate-200">
                  Signed in as <strong>{user.email}</strong>
                </div>
                <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                  Verified: {String(user.emailVerified)} · Firestore cloud sync active
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {t.common.signOut}
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-slate-600 dark:text-slate-400">
                  All frontend workflows, 16-language localization, and Demo Mode operate without any external database credentials. Optional Google Sign-In persists reports to Firestore when configured.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="px-3 py-1.5 rounded bg-slate-900 dark:bg-blue-600 text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {t.common.signIn}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
