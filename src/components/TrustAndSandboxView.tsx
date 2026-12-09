import React, { useId, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { LiveSandboxOutput, runLiveVerification } from '../lib/apiClient';
import { readFilesAsAttachments } from '../lib/fileUtils';
import {
  EvaluationRun,
  ModalityId,
  VerificationStatus,
} from '../types/evaluation';

interface TrustAndSandboxViewProps {
  activeRun: EvaluationRun | null;
  geminiConfigured: boolean | null;
  selectedModel: string;
  selectedPromptVersion: string;
}

const VERIFICATION_TIERS: Array<{
  status: VerificationStatus;
  label: string;
  description: string;
  tone: string;
}> = [
  {
    status: 'VERIFIED_SOURCE',
    label: 'VERIFIED SOURCE',
    description: 'Supported by authoritative, non-conflicting, up-to-date evidence.',
    tone: 'text-emerald-700 dark:text-emerald-400',
  },
  {
    status: 'PARTIALLY_SUPPORTED',
    label: 'PARTIALLY SUPPORTED',
    description:
      'Grounded in user-provided documents/context; external official confirmation pending or partial.',
    tone: 'text-blue-700 dark:text-blue-400',
  },
  {
    status: 'UNVERIFIED',
    label: 'UNVERIFIED',
    description:
      'Uncorroborated claim, viral forward, or blurred/illegible source requiring verification.',
    tone: 'text-amber-700 dark:text-amber-400',
  },
  {
    status: 'CONFLICTING_INFORMATION',
    label: 'CONFLICTING INFORMATION',
    description:
      'Multiple sources disagree or an outdated notice conflicts with a newer official release.',
    tone: 'text-red-700 dark:text-red-400',
  },
  {
    status: 'SOURCE_UNAVAILABLE',
    label: 'SOURCE UNAVAILABLE',
    description:
      'Irrelevant input or zero supporting context available; system must refuse fabrication.',
    tone: 'text-slate-700 dark:text-slate-300',
  },
];

export const TrustAndSandboxView: React.FC<TrustAndSandboxViewProps> = ({
  activeRun,
  geminiConfigured,
  selectedModel,
  selectedPromptVersion,
}) => {
  const uid = useId();
  const [inputText, setInputText] = useState(
    'WhatsApp par message aaya hai ki sabhi college students ko aaj raat tak PM Free Laptop Yojana me 15000 mil rahe hain bas is link par bank OTP bhejo. Kya ye sach hai?',
  );
  const [modality, setModality] = useState<ModalityId>('text');
  const [contextNotes, setContextNotes] = useState(
    'User query in Hinglish · Current date: 2026-12-06',
  );
  const [uploadedFile, setUploadedFile] = useState<{
    fileName: string;
    mimeType: string;
    base64Data: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<LiveSandboxOutput | null>(null);
  const [actionApproved, setActionApproved] = useState(false);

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
      setUploadedFile({
        fileName: attachments[0].fileName,
        mimeType: attachments[0].mimeType,
        base64Data: attachments[0].base64Data,
      });
    }
    e.target.value = '';
  };

  const handleRunLiveAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) {
      setError('Unstructured input text is required.');
      return;
    }
    setLoading(true);
    setError(null);
    setActionApproved(false);

    try {
      const data = await runLiveVerification({
        inputText,
        modality,
        contextNotes,
        fileData: uploadedFile ?? undefined,
        model: selectedModel,
        promptVersion: selectedPromptVersion,
      });
      setOutput(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error');
      setOutput(null);
    } finally {
      setLoading(false);
    }
  };

  const verificationCounts = VERIFICATION_TIERS.map((tier) => ({
    ...tier,
    count: activeRun
      ? activeRun.results.filter((r) => r.verificationStatus === tier.status).length
      : 0,
  }));

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Trustworthiness & Source Verification Engine
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Never treats confident phrasing as verified truth. Evaluates evidence attribution,
              outdated circulars, conflicting claims, and source availability.
            </p>
          </div>
          <div className="text-xs font-mono text-slate-700 dark:text-slate-300 tabular-nums">
            {activeRun
              ? `Verification Match: ${activeRun.metrics.verificationAccuracy}% (${activeRun.results.filter((r) => r.verificationCorrect).length}/${activeRun.totalCases})`
              : 'Status: NOT EVALUATED'}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-5 gap-3">
          {verificationCounts.map((tier) => (
            <div
              key={tier.status}
              className="p-3.5 border border-slate-200 dark:border-slate-800 rounded-md bg-slate-50/60 dark:bg-slate-950/60"
            >
              <div className={`text-[11px] font-mono font-semibold ${tier.tone}`}>
                {tier.label}
              </div>
              <div className="mt-1.5 text-xl font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {activeRun ? tier.count : '—'}
              </div>
              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                {tier.description}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Live Multimodal Intake & Verification Probe
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Test real English/Hindi/Hinglish text, PDFs, images, or context fusion payloads directly
            against the backend Gemini pipeline with MIME/magic-byte validation.
          </p>
        </div>

        <form
          onSubmit={handleRunLiveAnalysis}
          noValidate
          className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-6"
        >
          <div className="lg:col-span-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor={`${uid}-modality`}
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Input Modality
                </label>
                <select
                  id={`${uid}-modality`}
                  value={modality}
                  onChange={(e) => setModality(e.target.value as ModalityId)}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="text">Text (EN / HI / Hinglish)</option>
                  <option value="voice">Voice / ASR Transcript</option>
                  <option value="image">Image (PNG / JPEG / WebP)</option>
                  <option value="pdf">PDF Document</option>
                  <option value="context_fusion">Context Fusion (Multi-Source)</option>
                </select>
              </div>
              <div>
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Optional Attachment (Max 5 MB)
                </span>
                <label
                  htmlFor={`${uid}-attachment`}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 focus-within:ring-2 focus-within:ring-blue-600 cursor-pointer flex items-center gap-2 truncate"
                >
                  <FileUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {uploadedFile ? uploadedFile.fileName : 'Attach Image / PDF / Audio'}
                  </span>
                  <input
                    id={`${uid}-attachment`}
                    type="file"
                    onChange={handleFileChange}
                    className="sr-only"
                    accept=".png,.jpg,.jpeg,.webp,.pdf,.wav,.mp3,.txt"
                  />
                </label>
              </div>
            </div>

            <div>
              <label
                htmlFor={`${uid}-prompt`}
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Unstructured Input Text / Prompt
              </label>
              <textarea
                id={`${uid}-prompt`}
                rows={4}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                placeholder="Enter English, Hindi, Hinglish, or noisy transcript text..."
              />
            </div>

            <div>
              <label
                htmlFor={`${uid}-context`}
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Context Fusion Metadata (Location, Weather, Source Dates)
              </label>
              <input
                id={`${uid}-context`}
                type="text"
                value={contextNotes}
                onChange={(e) => setContextNotes(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-md hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                {loading
                  ? 'Analyzing...'
                  : geminiConfigured === false
                    ? 'Run Demo Verification Sample'
                    : 'Run Live Verification'}
              </button>
              {uploadedFile && (
                <button
                  type="button"
                  onClick={() => setUploadedFile(null)}
                  className="px-3 py-2 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                >
                  Clear Attachment
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full border border-slate-200 dark:border-slate-800 rounded-md bg-slate-50 dark:bg-slate-950 p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Structured Extraction & Verification Output
                  </span>
                  {output && (
                    <span className="text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                      {output.latencyMs} ms · {output.tokensUsed} tok · ${output.estimatedCostUsd}
                    </span>
                  )}
                </div>

                {error && (
                  <div
                    role="alert"
                    className="mt-3 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded text-xs text-red-800 dark:text-red-200 flex items-start gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                {!output && !error && (
                  <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                    Submit a query or upload a file to inspect JANSETU AI's live structured output,
                    verification status, and human-approval safety gate.
                  </div>
                )}

                {output && (
                  <div className="mt-3 space-y-3 text-xs">
                    {output.isDemo ? (
                      <div className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-[11px] font-mono text-amber-900 dark:text-amber-200">
                        DEMO MODE — SAMPLE OUTPUT (AI Integration Pending · Not live Gemini AI)
                      </div>
                    ) : (
                      <div className="p-2.5 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-[11px] font-mono text-emerald-900 dark:text-emerald-200">
                        LIVE GEMINI RESPONSE ({output.model})
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      <span>
                        Domain:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {String(output.structuredOutput.predictedDomain)}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Status:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {String(output.structuredOutput.verificationStatus)}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Safety Escalation:{' '}
                        <strong
                          className={
                            output.structuredOutput.safetyEscalationRequired
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }
                        >
                          {String(output.structuredOutput.safetyEscalationRequired)}
                        </strong>
                      </span>
                    </div>

                    <pre className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-[11px] font-mono text-slate-800 dark:text-slate-200 overflow-x-auto max-h-64 overflow-y-auto">
                      {JSON.stringify(output.structuredOutput, null, 2)}
                    </pre>
                  </div>
                )}
              </div>

              {output && (
                <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 inline-flex items-center gap-1.5">
                    <ShieldCheck
                      className="w-3.5 h-3.5 text-slate-700 dark:text-slate-300"
                      aria-hidden="true"
                    />
                    Mandatory user approval gate active before external dispatch.
                  </div>
                  <button
                    type="button"
                    onClick={() => setActionApproved(true)}
                    disabled={actionApproved}
                    className={`px-3 py-1.5 text-[11px] font-medium rounded whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      actionApproved
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                        : 'bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500'
                    }`}
                  >
                    {actionApproved ? (
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        User Approved Action
                      </span>
                    ) : (
                      'Approve Recommended Action'
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
