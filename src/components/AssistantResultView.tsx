import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Languages,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { getLanguageMeta, getTranslation } from '../i18n/translations';
import { AssistantRunRecord, LanguageCode } from '../types/assistant';

interface AssistantResultViewProps {
  record: AssistantRunRecord;
  globalLanguage: LanguageCode;
  showOriginalCompare: boolean;
  onToggleOriginalCompare: () => void;
  onApproveAction: () => void;
}

export const AssistantResultView: React.FC<AssistantResultViewProps> = ({
  record,
  globalLanguage,
  showOriginalCompare,
  onToggleOriginalCompare,
  onApproveAction,
}) => {
  const t = getTranslation(globalLanguage);
  const outputDir = getLanguageMeta(record.outputLanguage as LanguageCode).dir;

  return (
    <section
      dir={outputDir}
      aria-label="Structured AI Analysis Report"
      className="space-y-4"
    >
      {record.isDemo ? (
        <div
          role="note"
          className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5"
        >
          <AlertTriangle
            className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <div className="font-semibold font-mono">
              DEMO MODE — SAMPLE RESPONSE (AI Integration Pending)
            </div>
            <p className="mt-0.5">
              This is a sample demonstration response generated without live Gemini AI. It is not
              AI-verified or sourced from external databases. Add{' '}
              <code className="font-mono">GEMINI_API_KEY</code> on the backend later to enable live
              Gemini analysis.
            </p>
          </div>
        </div>
      ) : (
        <div
          role="note"
          className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 font-mono flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <span>
            LIVE GEMINI ANALYSIS ({record.model}) — Generated server-side via Google Gemini API.
          </span>
        </div>
      )}

      {record.result.aiAnalysis.safetyAlert && (
        <div
          role="alert"
          className="p-4 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 text-xs text-red-900 dark:text-red-100 flex items-start gap-2.5"
        >
          <ShieldAlert
            className="w-5 h-5 text-red-700 dark:text-red-400 shrink-0"
            aria-hidden="true"
          />
          <div>
            <div className="font-semibold">Safety / Emergency Escalation Triggered</div>
            <p className="mt-0.5">{record.result.aiAnalysis.domainGuidanceNote}</p>
          </div>
        </div>
      )}

      {/* Meta Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-slate-600 dark:text-slate-300">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            Domain: <strong className="text-slate-900 dark:text-slate-100">{record.domain}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Detected Input:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {record.result.understanding.detectedLanguage}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Confidence:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {record.result.confidenceAndLimitations.confidenceLevel}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Verification:{' '}
            <strong className="text-amber-800 dark:text-amber-300">
              {record.result.evidenceAndReferences.verificationStatus}
            </strong>
          </span>
        </div>
        <div className="flex items-center gap-3 tabular-nums">
          <span>{record.latencyMs} ms</span>
          <span aria-hidden="true">·</span>
          <span>{record.tokensUsed} tok</span>
          <span aria-hidden="true">·</span>
          <span>${record.estimatedCostUsd}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Section 1: Understanding */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            1. {t.sections.understanding}
          </h2>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            {record.result.understanding.summary}
          </p>
          <div className="pt-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Intent: {record.result.understanding.intent}
            {record.result.understanding.secondaryDomains.length > 0 &&
              ` · Secondary: ${record.result.understanding.secondaryDomains.join(', ')}`}
          </div>
        </div>

        {/* Section 2: Extracted Information */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-2 text-xs">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            2. {t.sections.extractedInfo}
          </h2>
          <div>
            <span className="font-medium text-slate-600 dark:text-slate-400">Entities: </span>
            <span className="font-mono text-slate-800 dark:text-slate-200">
              {record.result.extractedInfo.entities.join(', ') || 'None extracted'}
            </span>
          </div>
          {record.result.extractedInfo.keyFacts.length > 0 && (
            <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
              {record.result.extractedInfo.keyFacts.map((fact, idx) => (
                <li key={idx}>{fact}</li>
              ))}
            </ul>
          )}
          {record.result.extractedInfo.missingInformation.length > 0 && (
            <div className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
              <strong>Missing Information:</strong>{' '}
              {record.result.extractedInfo.missingInformation.join('; ')}
            </div>
          )}
        </div>

        {/* Section 3: AI Analysis & Side-by-Side Multilingual Toggle */}
        <div className="lg:col-span-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              3. {t.sections.aiAnalysis}
            </h2>
            <button
              type="button"
              aria-pressed={showOriginalCompare}
              onClick={onToggleOriginalCompare}
              className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Languages className="w-3.5 h-3.5" aria-hidden="true" />
              {showOriginalCompare
                ? 'Hide Original vs Translated'
                : 'Compare Original vs Translated'}
            </button>
          </div>

          {showOriginalCompare ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 min-w-0">
                <div className="text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                  ORIGINAL ({record.result.understanding.detectedLanguage})
                </div>
                <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                  {record.result.aiAnalysis.originalLanguageText}
                </p>
              </div>
              <div className="p-3.5 rounded-md bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 min-w-0">
                <div className="text-[11px] font-mono font-semibold text-blue-700 dark:text-blue-400 mb-1.5">
                  TRANSLATED ({record.outputLanguage.toUpperCase()})
                </div>
                <p className="text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words leading-relaxed">
                  {record.result.aiAnalysis.translatedOutput ||
                    record.result.aiAnalysis.responseText}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
              {record.result.aiAnalysis.responseText}
            </p>
          )}

          {record.result.aiAnalysis.domainGuidanceNote && (
            <p className="text-[11px] text-slate-600 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-2.5">
              {record.result.aiAnalysis.domainGuidanceNote}
            </p>
          )}
        </div>

        {/* Section 4: Evidence & References */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-2.5 text-xs">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            4. {t.sections.evidenceAndReferences}
          </h2>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium text-slate-800 dark:text-slate-200">
            {record.result.evidenceAndReferences.verificationNotice ||
              t.common.notIndependentlyVerified}
          </div>
          {record.result.evidenceAndReferences.sources.length > 0 ? (
            <ul className="space-y-1.5">
              {record.result.evidenceAndReferences.sources.map((src, i) => (
                <li key={i} className="text-slate-700 dark:text-slate-300">
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    [{src.reliability}]
                  </span>{' '}
                  <strong>{src.title}</strong>
                  {src.date ? ` (${src.date})` : ''} — {src.note}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-500 dark:text-slate-400">
              No external verified sources attached. User-supplied context is marked accordingly.
            </p>
          )}
        </div>

        {/* Section 5: Confidence & Limitations */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-2 text-xs">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            5. {t.sections.confidenceAndLimitations}
          </h2>
          <div className="text-slate-700 dark:text-slate-300">
            Confidence Level:{' '}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {record.result.confidenceAndLimitations.confidenceLevel}
            </strong>
          </div>
          {record.result.confidenceAndLimitations.uncertaintyNotes.length > 0 && (
            <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
              {record.result.confidenceAndLimitations.uncertaintyNotes.map((u, idx) => (
                <li key={idx}>{u}</li>
              ))}
            </ul>
          )}
          {record.result.confidenceAndLimitations.limitations.length > 0 && (
            <ul className="list-disc pl-4 space-y-1 text-slate-500 dark:text-slate-400">
              {record.result.confidenceAndLimitations.limitations.map((lim, idx) => (
                <li key={idx}>{lim}</li>
              ))}
            </ul>
          )}
        </div>

        {/* Section 6: Recommended Actions + User Approval Gate */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            6. {t.sections.recommendedActions}
          </h2>
          <ul className="list-disc pl-4 space-y-1.5 text-slate-700 dark:text-slate-300">
            {record.result.recommendedActions.actions.map((act, idx) => (
              <li key={idx}>{act}</li>
            ))}
          </ul>
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
              <ShieldCheck
                className="w-4 h-4 text-blue-600 dark:text-blue-400"
                aria-hidden="true"
              />
              Human approval mandatory before executing external actions.
            </span>
            <button
              type="button"
              onClick={onApproveAction}
              disabled={record.userApprovedAction}
              className={`px-3.5 py-1.5 rounded-md font-medium whitespace-nowrap inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                record.userApprovedAction
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                  : 'bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              {record.userApprovedAction ? t.common.approved : t.common.approveAction}
            </button>
          </div>
        </div>

        {/* Section 7: Next Steps */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-2 text-xs">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            7. {t.sections.nextSteps}
          </h2>
          <ol className="list-decimal pl-4 space-y-1.5 text-slate-700 dark:text-slate-300">
            {record.result.nextSteps.map((step, idx) => (
              <li key={idx}>{step}</li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
};
