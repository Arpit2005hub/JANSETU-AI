import React, { useEffect, useId, useState } from 'react';
import {
  AlertTriangle,
  FileUp,
  Mic,
  MicOff,
  Play,
  Save,
  ShieldAlert,
  Trash2,
  Volume2,
} from 'lucide-react';
import { DOMAIN_CONFIGS } from '../data/domainConfigs';
import { useSpeechInput } from '../hooks/useSpeechInput';
import { getTranslation, SUPPORTED_LANGUAGES } from '../i18n/translations';
import { analyzeAssistant } from '../lib/apiClient';
import { readFilesAsAttachments } from '../lib/fileUtils';
import {
  AssistantRunRecord,
  LanguageCode,
  UploadedAttachment,
} from '../types/assistant';
import { DOMAIN_META, DomainId, ModalityId } from '../types/evaluation';
import { AssistantResultView } from './AssistantResultView';

interface AssistantAndDomainsViewProps {
  mode: 'assistant' | DomainId;
  globalLanguage: LanguageCode;
  selectedModel: string;
  selectedPromptVersion: string;
  geminiConfigured: boolean | null;
  initialQuery?: { text: string; domainMode: 'auto' | DomainId; key: number } | null;
  onSaveAnalysis: (record: AssistantRunRecord) => Promise<void>;
  onApproveAction: (recordId: string) => Promise<void>;
  onRecordActivity: (label: string) => void;
}

export const AssistantAndDomainsView: React.FC<AssistantAndDomainsViewProps> = ({
  mode,
  globalLanguage,
  selectedModel,
  selectedPromptVersion,
  geminiConfigured,
  initialQuery,
  onSaveAnalysis,
  onApproveAction,
  onRecordActivity,
}) => {
  const uid = useId();
  const t = getTranslation(globalLanguage);
  const isAssistant = mode === 'assistant';
  const domainCfg = !isAssistant ? DOMAIN_CONFIGS[mode] : null;

  const [inputText, setInputText] = useState('');
  const [contextNotes, setContextNotes] = useState('');
  const [domainMode, setDomainMode] = useState<'auto' | DomainId>(
    isAssistant ? 'auto' : mode,
  );
  const [workflowTask, setWorkflowTask] = useState<string>(
    domainCfg ? domainCfg.workflows[0] : 'General Multimodal Intelligence',
  );
  const [modality, setModality] = useState<ModalityId>('text');
  const [inputLanguage, setInputLanguage] = useState<'auto' | LanguageCode>('auto');
  const [outputLanguage, setOutputLanguage] = useState<LanguageCode>(globalLanguage);
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentRecord, setCurrentRecord] = useState<AssistantRunRecord | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);
  const [showOriginalCompare, setShowOriginalCompare] = useState(false);

  const { isRecording, voiceError, clearVoiceError, toggleRecording, speakText } =
    useSpeechInput();

  useEffect(() => {
    setDomainMode(mode === 'assistant' ? 'auto' : mode);
    if (mode !== 'assistant') {
      setWorkflowTask(DOMAIN_CONFIGS[mode].workflows[0]);
    } else {
      setWorkflowTask('General Multimodal Intelligence');
    }
    setError(null);
    clearVoiceError();
  }, [mode, clearVoiceError]);

  useEffect(() => {
    setOutputLanguage(globalLanguage);
  }, [globalLanguage]);

  useEffect(() => {
    if (initialQuery && mode === 'assistant') {
      setInputText(initialQuery.text);
      setDomainMode(initialQuery.domainMode);
    }
  }, [initialQuery, mode]);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const { attachments: loaded, errors } = await readFilesAsAttachments(fileList, {
      maxFiles: 5,
    });
    if (errors.length > 0) {
      setError(errors[0]);
    } else {
      setError(null);
    }

    if (loaded.length > 0) {
      setAttachments((prev) => [...prev, ...loaded].slice(0, 5));
      const hasPdf = loaded.some((f) => f.mimeType === 'application/pdf');
      const hasImg = loaded.some((f) => f.mimeType.startsWith('image/'));
      setModality(
        loaded.length > 1 ? 'context_fusion' : hasPdf ? 'pdf' : hasImg ? 'image' : modality,
      );
    }
    e.target.value = '';
  };

  const handleVoiceToggle = () => {
    const langForSpeech: LanguageCode =
      inputLanguage === 'auto' ? globalLanguage : inputLanguage;
    const started = toggleRecording(langForSpeech, (transcript) => {
      setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
    });
    if (started) {
      setModality('voice');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) {
      setError('Please enter text, voice transcript, or instructions before analyzing.');
      return;
    }

    setLoading(true);
    setError(null);
    setSavedFlag(false);

    try {
      const data = await analyzeAssistant({
        inputText: inputText.trim(),
        modality,
        domainMode,
        workflowTask,
        inputLanguage,
        outputLanguage,
        contextNotes: contextNotes.trim() || undefined,
        files: attachments.map((a) => ({
          fileName: a.fileName,
          mimeType: a.mimeType,
          base64Data: a.base64Data,
        })),
        model: selectedModel,
      });

      const structured = data.result;
      const isDemoResponse = Boolean(data.isDemo || structured.isDemo);
      const newRecord: AssistantRunRecord = {
        id: `anl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: `${isDemoResponse ? '[Demo] ' : ''}${DOMAIN_META[structured.understanding.domain]?.shortLabel ?? 'Universal'}: ${inputText.trim().slice(0, 48)}`,
        domain: structured.understanding.domain,
        modality,
        workflowTask,
        inputLanguage: structured.understanding.detectedLanguage || inputLanguage,
        outputLanguage,
        inputText: inputText.trim(),
        contextNotes: contextNotes.trim() || undefined,
        attachmentNames: attachments.map((a) => a.fileName),
        result: structured,
        model: String(data.model ?? selectedModel),
        promptVersion: selectedPromptVersion,
        latencyMs: Number(data.latencyMs ?? 0),
        tokensUsed: Number(data.tokensUsed ?? 0),
        estimatedCostUsd: Number(data.estimatedCostUsd ?? 0),
        userApprovedAction: false,
        isDemo: isDemoResponse,
        createdAt: new Date().toISOString(),
      };

      setCurrentRecord(newRecord);
      onRecordActivity(
        `Analyzed ${DOMAIN_META[newRecord.domain].shortLabel} query (${newRecord.inputLanguage} → ${newRecord.outputLanguage})`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error during AI analysis');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCurrent = async () => {
    if (!currentRecord) return;
    await onSaveAnalysis(currentRecord);
    setSavedFlag(true);
    onRecordActivity(`Saved report "${currentRecord.title.slice(0, 36)}"`);
  };

  const handleApproveCurrent = async () => {
    if (!currentRecord) return;
    const updated = { ...currentRecord, userApprovedAction: true };
    setCurrentRecord(updated);
    await onApproveAction(updated.id);
    onRecordActivity(`User approved action for ${updated.domain}`);
  };

  const pageHeading = isAssistant ? t.nav.assistant : t.nav[mode];

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              {pageHeading}
            </h1>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {domainCfg
                ? domainCfg.subtitle
                : 'Accepts text, voice, images, multiple PDFs, and mixed-language context — routing across 7 domains in 16 languages.'}
            </p>
          </div>
          {domainCfg && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {domainCfg.sampleInputs.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => {
                    setInputText(sample.text);
                    setContextNotes(sample.context);
                    setError(null);
                  }}
                  className="px-2.5 py-1.5 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  Load: {sample.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {domainCfg?.safetyBanner && (
          <div
            role="note"
            className="mt-4 p-3 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5"
          >
            <AlertTriangle
              className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400"
              aria-hidden="true"
            />
            <span>{domainCfg.safetyBanner}</span>
          </div>
        )}

        {geminiConfigured === false && (
          <div className="mt-4 p-3 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200">
            <strong>AI Integration Pending · Demo Mode Active:</strong> Running without{' '}
            <code className="font-mono">GEMINI_API_KEY</code>. Submitting generates clearly
            labelled sample responses for demonstration only (not live Gemini output). Gemini API
            integration can be enabled later on the backend.
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {domainCfg ? (
              <div>
                <label
                  htmlFor={`${uid}-workflow`}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Domain Workflow
                </label>
                <select
                  id={`${uid}-workflow`}
                  value={workflowTask}
                  onChange={(e) => setWorkflowTask(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {domainCfg.workflows.map((wf) => (
                    <option key={wf} value={wf}>
                      {wf}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label
                  htmlFor={`${uid}-domain-mode`}
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  {t.common.domainRouting}
                </label>
                <select
                  id={`${uid}-domain-mode`}
                  value={domainMode}
                  onChange={(e) => setDomainMode(e.target.value as 'auto' | DomainId)}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="auto">Automatic Domain Detection</option>
                  {(Object.keys(DOMAIN_META) as DomainId[]).map((d) => (
                    <option key={d} value={d}>
                      {DOMAIN_META[d].label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor={`${uid}-in-lang`}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                {t.common.inputLanguage}
              </label>
              <select
                id={`${uid}-in-lang`}
                value={inputLanguage}
                onChange={(e) => setInputLanguage(e.target.value as 'auto' | LanguageCode)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="auto">{t.common.autoDetect} (16 Languages)</option>
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} — {l.nativeName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor={`${uid}-out-lang`}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                {t.common.outputLanguage}
              </label>
              <select
                id={`${uid}-out-lang`}
                value={outputLanguage}
                onChange={(e) => setOutputLanguage(e.target.value as LanguageCode)}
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
              <label
                htmlFor={`${uid}-modality`}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Input Format
              </label>
              <select
                id={`${uid}-modality`}
                value={modality}
                onChange={(e) => setModality(e.target.value as ModalityId)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="text">Text / Mixed-Language</option>
                <option value="voice">Voice / Audio Transcript</option>
                <option value="image">Photograph / Scan</option>
                <option value="pdf">PDF Document(s)</option>
                <option value="context_fusion">Multi-Document + Context Fusion</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor={`${uid}-input-text`}
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Human Input (Any Language)
              </label>
              <button
                type="button"
                aria-pressed={isRecording}
                onClick={handleVoiceToggle}
                className={`px-2.5 py-1 text-[11px] font-medium rounded border inline-flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  isRecording
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {isRecording ? (
                  <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {isRecording ? t.common.stopVoice : t.common.recordVoice}
              </button>
            </div>
            <textarea
              id={`${uid}-input-text`}
              rows={4}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                domainCfg?.placeholder ??
                'Ask in Hindi and receive an answer in English, or paste unstructured notes, reports, circulars, or queries...'
              }
              className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {voiceError && (
              <p role="alert" className="mt-1 text-[11px] text-amber-800 dark:text-amber-300">
                {voiceError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
            <div className="lg:col-span-7">
              <label
                htmlFor={`${uid}-context`}
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                {domainCfg?.extraFieldsLabel ?? t.common.contextLabel}
              </label>
              <input
                id={`${uid}-context`}
                type="text"
                value={contextNotes}
                onChange={(e) => setContextNotes(e.target.value)}
                placeholder={
                  domainCfg?.extraPlaceholder ??
                  'Location, date, weather conditions, reference source, or urgency details'
                }
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="lg:col-span-5">
              <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {t.common.uploadFiles} (Max 5 MB/file)
              </span>
              <label
                htmlFor={`${uid}-file-upload`}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 focus-within:ring-2 focus-within:ring-blue-600 cursor-pointer flex items-center gap-2"
              >
                <FileUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {attachments.length > 0
                    ? `${attachments.length} file(s) attached`
                    : 'Choose PNG, JPEG, PDF, Audio, TXT'}
                </span>
                <input
                  id={`${uid}-file-upload`}
                  type="file"
                  multiple
                  onChange={handleFilesSelected}
                  className="sr-only"
                  accept=".png,.jpg,.jpeg,.webp,.pdf,.wav,.mp3,.txt"
                />
              </label>
            </div>
          </div>

          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2" aria-label="Attached files">
              {attachments.map((file, idx) => (
                <div
                  key={`${file.fileName}-${idx}`}
                  className="px-2.5 py-1 text-[11px] font-mono bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded flex items-center gap-2 text-slate-700 dark:text-slate-200"
                >
                  <span>{file.fileName}</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    ({Math.max(1, Math.round(file.sizeBytes / 1024))} KB)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-slate-500 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                    aria-label={`Remove ${file.fileName}`}
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-md hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {loading
                ? t.common.analyzing
                : geminiConfigured === false
                  ? `${t.common.analyze} (Demo Mode)`
                  : t.common.analyze}
            </button>

            {currentRecord && (
              <>
                <button
                  type="button"
                  onClick={handleSaveCurrent}
                  disabled={savedFlag}
                  className="px-3.5 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 inline-flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  {savedFlag ? t.common.saved : t.common.saveReport}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    speakText(currentRecord.result.aiAnalysis.responseText, outputLanguage)
                  }
                  className="px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.common.speakOutput}
                </button>
              </>
            )}
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="mt-4 p-3.5 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-start gap-2"
          >
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {currentRecord && (
        <AssistantResultView
          record={currentRecord}
          globalLanguage={globalLanguage}
          showOriginalCompare={showOriginalCompare}
          onToggleOriginalCompare={() => setShowOriginalCompare((prev) => !prev)}
          onApproveAction={handleApproveCurrent}
        />
      )}
    </div>
  );
};
