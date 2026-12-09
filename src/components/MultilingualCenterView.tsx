import React, { useId, useState } from 'react';
import {
  FileUp,
  Languages,
  Mic,
  MicOff,
  Play,
  ShieldAlert,
  Volume2,
} from 'lucide-react';
import { useSpeechInput } from '../hooks/useSpeechInput';
import {
  getLanguageMeta,
  getTranslation,
  SUPPORTED_LANGUAGES,
} from '../i18n/translations';
import { translateContent, TranslationOutput } from '../lib/apiClient';
import { readFilesAsAttachments } from '../lib/fileUtils';
import { LanguageCode, UploadedAttachment } from '../types/assistant';

interface MultilingualCenterViewProps {
  globalLanguage: LanguageCode;
  selectedModel: string;
  geminiConfigured: boolean | null;
  onChangeGlobalLanguage: (lang: LanguageCode) => void;
  onRecordActivity: (label: string) => void;
}

export const MultilingualCenterView: React.FC<MultilingualCenterViewProps> = ({
  globalLanguage,
  selectedModel,
  geminiConfigured,
  onChangeGlobalLanguage,
  onRecordActivity,
}) => {
  const uid = useId();
  const t = getTranslation(globalLanguage);
  const [sourceLang, setSourceLang] = useState<'auto' | LanguageCode>('auto');
  const [targetLang, setTargetLang] = useState<LanguageCode>('en');
  const [inputText, setInputText] = useState(
    'किसान भाइयों के लिए सूचना: इस सप्ताह भारी बारिश की संभावना है, इसलिए खेत में जल निकासी की व्यवस्था सुनिश्चित करें।',
  );
  const [attachedFile, setAttachedFile] = useState<UploadedAttachment | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TranslationOutput | null>(null);
  const [showDictInspector, setShowDictInspector] = useState(false);

  const { isRecording, voiceError, toggleRecording, speakText } = useSpeechInput();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const { attachments, errors } = await readFilesAsAttachments(fileList, {
      maxFiles: 1,
    });
    if (errors.length > 0) {
      setError(errors[0]);
    } else if (attachments[0]) {
      setError(null);
      setAttachedFile(attachments[0]);
    }
    e.target.value = '';
  };

  const handleVoiceInput = () => {
    const langCode: LanguageCode = sourceLang === 'auto' ? globalLanguage : sourceLang;
    toggleRecording(langCode, (txt) => {
      setInputText((prev) => (prev ? `${prev} ${txt}` : txt));
    });
  };

  const handleTranslate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() && !attachedFile) {
      setError('Provide text or a document/image to translate.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await translateContent({
        text: inputText,
        sourceLanguage: sourceLang,
        targetLanguage: targetLang,
        fileData: attachedFile
          ? {
              fileName: attachedFile.fileName,
              mimeType: attachedFile.mimeType,
              base64Data: attachedFile.base64Data,
            }
          : undefined,
        model: selectedModel,
      });
      setResult(data);
      onRecordActivity(`Translated text/document to ${targetLang.toUpperCase()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error during translation');
    } finally {
      setLoading(false);
    }
  };

  const targetDir = getLanguageMeta(targetLang).dir;
  const sourceDir = sourceLang === 'auto' ? 'ltr' : getLanguageMeta(sourceLang).dir;
  const displayError = error || voiceError;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              {t.nav.multilingual} (16 Languages & Document Translation)
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Auto-detect input language (including Hinglish & Urdu RTL), translate uploaded
              PDFs/images, and compare original vs translated outputs side by side.
            </p>
          </div>
          <button
            type="button"
            aria-expanded={showDictInspector}
            onClick={() => setShowDictInspector((s) => !s)}
            className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {showDictInspector ? 'Hide Translation Matrix' : 'Centralized Translation Matrix (16)'}
          </button>
        </div>

        {geminiConfigured === false && (
          <div className="mt-4 p-3 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200">
            <strong>AI Integration Pending · Demo Mode Active:</strong> UI localization across all
            16 languages (including Urdu RTL) works offline with zero API keys. Translation preview
            returns clearly labelled sample text until <code className="font-mono">GEMINI_API_KEY</code>{' '}
            is added on the backend.
          </div>
        )}

        <div className="mt-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2">
            Global Dashboard Language (Click any language to localize entire platform, incl. Urdu RTL):
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Supported dashboard languages">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const active = lang.code === globalLanguage;
              return (
                <button
                  key={lang.code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeGlobalLanguage(lang.code)}
                  className={`px-2.5 py-1 text-[11px] rounded border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    active
                      ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600 font-semibold'
                      : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {lang.nativeName} ({lang.code.toUpperCase()})
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleTranslate} noValidate className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor={`${uid}-src-lang`}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                {t.common.inputLanguage}
              </label>
              <select
                id={`${uid}-src-lang`}
                value={sourceLang}
                onChange={(e) => setSourceLang(e.target.value as 'auto' | LanguageCode)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="auto">{t.common.autoDetect}</option>
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} — {l.nativeName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor={`${uid}-tgt-lang`}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                {t.common.outputLanguage}
              </label>
              <select
                id={`${uid}-tgt-lang`}
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value as LanguageCode)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} — {l.nativeName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Optional Document / Image (PDF, PNG, JPEG)
              </span>
              <label
                htmlFor={`${uid}-doc-upload`}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 focus-within:ring-2 focus-within:ring-blue-600 cursor-pointer flex items-center gap-2 truncate"
              >
                <FileUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {attachedFile ? attachedFile.fileName : 'Attach Document to Translate'}
                </span>
                <input
                  id={`${uid}-doc-upload`}
                  type="file"
                  onChange={handleFileChange}
                  className="sr-only"
                  accept=".png,.jpg,.jpeg,.webp,.pdf,.txt"
                />
              </label>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor={`${uid}-source-text`}
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Source Text or Document Instructions
              </label>
              <button
                type="button"
                aria-pressed={isRecording}
                onClick={handleVoiceInput}
                className={`px-2.5 py-1 text-[11px] font-medium rounded border inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  isRecording
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                }`}
              >
                {isRecording ? (
                  <MicOff className="w-3 h-3" aria-hidden="true" />
                ) : (
                  <Mic className="w-3 h-3" aria-hidden="true" />
                )}
                {isRecording ? t.common.stopVoice : t.common.recordVoice}
              </button>
            </div>
            <textarea
              id={`${uid}-source-text`}
              dir={sourceDir}
              rows={4}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-md hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {loading
                ? t.common.analyzing
                : geminiConfigured === false
                  ? `${t.common.translate} (Demo Preview)`
                  : t.common.translate}
            </button>
            {attachedFile && (
              <button
                type="button"
                onClick={() => setAttachedFile(null)}
                className="text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded px-2 py-1"
              >
                Clear Attachment
              </button>
            )}
          </div>
        </form>

        {displayError && (
          <div
            role="alert"
            className="mt-4 p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-center gap-2"
          >
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{displayError}</span>
          </div>
        )}
      </div>

      {result && (
        <section
          aria-label="Translation output comparison"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4"
        >
          {result.isDemo ? (
            <div className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 font-mono">
              DEMO MODE — SAMPLE TRANSLATION PREVIEW (AI Integration Pending · Not live Gemini translation)
            </div>
          ) : (
            <div className="p-2.5 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 font-mono">
              LIVE GEMINI TRANSLATION ({selectedModel})
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <Languages className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Original vs Translated Comparison</span>
            </div>
            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              Detected: {result.detectedLanguage} · {result.latencyMs} ms · {result.tokensUsed} tok
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div
              dir={sourceDir}
              className="p-4 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 min-w-0"
            >
              <div className="text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400 mb-2">
                EXTRACTED ORIGINAL ({result.detectedLanguage})
              </div>
              <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                {result.extractedOriginalText}
              </p>
            </div>

            <div
              dir={targetDir}
              className="p-4 rounded-md bg-blue-50/40 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 min-w-0"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-mono font-semibold text-blue-700 dark:text-blue-400">
                  TRANSLATED ({targetLang.toUpperCase()})
                </span>
                <button
                  type="button"
                  onClick={() => speakText(result.translatedText, targetLang)}
                  className="px-2 py-0.5 text-[11px] border border-blue-300 dark:border-blue-700 rounded text-blue-700 dark:text-blue-300 inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Volume2 className="w-3 h-3" aria-hidden="true" />
                  {t.common.speakOutput}
                </button>
              </div>
              <p className="text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words leading-relaxed">
                {result.translatedText}
              </p>
            </div>
          </div>

          {result.keyTerms.length > 0 && (
            <div className="text-xs text-slate-700 dark:text-slate-300">
              <strong>Key Terms Preserved:</strong>{' '}
              <span className="font-mono">{result.keyTerms.join(', ')}</span>
            </div>
          )}
          {result.uncertaintyNotes && (
            <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded p-2.5">
              <strong>Translation Notes / Ambiguity:</strong> {result.uncertaintyNotes}
            </div>
          )}
        </section>
      )}

      {showDictInspector && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 overflow-x-auto">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Centralized UI Translation Registry (16 Languages)
          </h2>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-2 px-3">Code</th>
                <th className="py-2 px-3">Language</th>
                <th className="py-2 px-3">Direction</th>
                <th className="py-2 px-3">Localized Tagline</th>
                <th className="py-2 px-3">Verification Label</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {SUPPORTED_LANGUAGES.map((l) => {
                const bundle = getTranslation(l.code);
                return (
                  <tr key={l.code}>
                    <td className="py-2 px-3 font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {l.code}
                    </td>
                    <td className="py-2 px-3 text-slate-700 dark:text-slate-300">
                      {l.name} ({l.nativeName})
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                      {l.dir.toUpperCase()}
                    </td>
                    <td dir={l.dir} className="py-2 px-3 text-slate-800 dark:text-slate-200">
                      {bundle.tagline}
                    </td>
                    <td dir={l.dir} className="py-2 px-3 text-slate-600 dark:text-slate-400">
                      {bundle.common.notIndependentlyVerified}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
