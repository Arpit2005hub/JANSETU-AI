import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Columns,
  Download,
  FileJson,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { getLanguageMeta, getTranslation } from '../i18n/translations';
import { downloadBlobFile } from '../lib/fileUtils';
import { AssistantRunRecord, LanguageCode } from '../types/assistant';
import { DOMAIN_META, DomainId, EvaluationRun } from '../types/evaluation';

interface ReportsAndHistoryViewProps {
  globalLanguage: LanguageCode;
  savedAnalyses: AssistantRunRecord[];
  runs: EvaluationRun[];
  selectedReportId: string | null;
  onSelectReportId: (id: string | null) => void;
  onDeleteAnalysis: (id: string) => Promise<void>;
  onApproveAction: (id: string) => Promise<void>;
  onExportEvalMarkdown: () => void;
}

export const ReportsAndHistoryView: React.FC<ReportsAndHistoryViewProps> = ({
  globalLanguage,
  savedAnalyses,
  runs,
  selectedReportId,
  onSelectReportId,
  onDeleteAnalysis,
  onApproveAction,
  onExportEvalMarkdown,
}) => {
  const t = getTranslation(globalLanguage);
  const [searchQuery, setSearchQuery] = useState('');
  const [domainFilter, setDomainFilter] = useState<'ALL' | DomainId>('ALL');
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const filteredAnalyses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return savedAnalyses.filter((a) => {
      if (domainFilter !== 'ALL' && a.domain !== domainFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.inputText.toLowerCase().includes(q) ||
        a.result.aiAnalysis.responseText.toLowerCase().includes(q)
      );
    });
  }, [savedAnalyses, searchQuery, domainFilter]);

  const activeReport =
    savedAnalyses.find((a) => a.id === selectedReportId) ??
    filteredAnalyses[0] ??
    null;

  const comparePair = compareIds
    .map((id) => savedAnalyses.find((a) => a.id === id))
    .filter((item): item is AssistantRunRecord => Boolean(item));

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const handleExportAnalysisJson = (rec: AssistantRunRecord) => {
    downloadBlobFile(
      JSON.stringify(rec, null, 2),
      'application/json;charset=utf-8',
      `jansetu-analysis-${rec.id}.json`,
    );
  };

  const handleExportAnalysisMarkdown = (rec: AssistantRunRecord) => {
    const md = [
      `# JANSETU AI Report: ${rec.title}`,
      `- Generated: ${rec.createdAt}`,
      `- Domain: ${rec.domain} | Modality: ${rec.modality}`,
      `- Languages: ${rec.inputLanguage} -> ${rec.outputLanguage}`,
      `- Verification Status: ${rec.result.evidenceAndReferences.verificationStatus}`,
      `- Verification Notice: ${rec.result.evidenceAndReferences.verificationNotice}`,
      `- User Approved Action: ${rec.userApprovedAction ? 'YES' : 'NO'}`,
      ``,
      `## 1. ${t.sections.understanding}`,
      rec.result.understanding.summary,
      ``,
      `## 2. ${t.sections.extractedInfo}`,
      `- Entities: ${rec.result.extractedInfo.entities.join(', ')}`,
      `- Missing Information: ${rec.result.extractedInfo.missingInformation.join('; ') || 'None'}`,
      ``,
      `## 3. ${t.sections.aiAnalysis}`,
      rec.result.aiAnalysis.responseText,
      ``,
      `### Original Language Summary (${rec.inputLanguage})`,
      rec.result.aiAnalysis.originalLanguageText,
      ``,
      `## 4. ${t.sections.recommendedActions}`,
      ...rec.result.recommendedActions.actions.map((a) => `- ${a}`),
      ``,
      `## 5. ${t.sections.nextSteps}`,
      ...rec.result.nextSteps.map((s, idx) => `${idx + 1}. ${s}`),
    ].join('\n');

    downloadBlobFile(
      md,
      'text/markdown;charset=utf-8',
      `jansetu-report-${rec.id}.md`,
    );
  };

  return (
    <div className="space-y-6">
      {/* Search, Filter & Export Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              {t.nav.reports}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Search saved multilingual analyses, compare two records side by side, inspect Original vs Translated text, and export Print/PDF, JSON, or Markdown reports.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              {t.common.exportPdf}
            </button>
            <button
              type="button"
              onClick={onExportEvalMarkdown}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export Eval Scorecard (.md)
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row gap-3 text-xs">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-2.5" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search saved reports"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search saved reports by title, input text, or AI response..."
              className="w-full ps-9 pe-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
          </div>
          <select
            aria-label="Filter reports by domain"
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value as 'ALL' | DomainId)}
            className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <option value="ALL">All 7 Domains</option>
            {(Object.keys(DOMAIN_META) as DomainId[]).map((d) => (
              <option key={d} value={d}>
                {DOMAIN_META[d].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Saved Reports Master-Detail Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Saved List */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3 no-print">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-200 pb-2 border-b border-slate-200 dark:border-slate-800">
            <span>Saved Reports ({filteredAnalyses.length})</span>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Eval Runs: {runs.length}
            </span>
          </div>

          {filteredAnalyses.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              {t.common.noDataYet}
            </div>
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-y-auto pe-1">
              {filteredAnalyses.map((rec) => {
                const selected = activeReport?.id === rec.id;
                const inCompare = compareIds.includes(rec.id);
                return (
                  <div
                    key={rec.id}
                    className={`p-3 rounded-md border text-xs transition-colors ${
                      selected
                        ? 'bg-slate-50 dark:bg-slate-800 border-slate-900 dark:border-blue-500'
                        : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectReportId(rec.id)}
                        className="text-start font-medium text-slate-900 dark:text-slate-100 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded flex-1"
                      >
                        {rec.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAnalysis(rec.id)}
                        className="text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 p-0.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                        aria-label={`Delete ${rec.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      <span>
                        {rec.domain} · {rec.inputLanguage} → {rec.outputLanguage}
                      </span>
                      <button
                        type="button"
                        aria-pressed={inCompare}
                        onClick={() => toggleCompare(rec.id)}
                        className={`px-1.5 py-0.5 rounded border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                          inCompare
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {inCompare ? 'Selected' : 'Compare'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Report Detail Viewer */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          {!activeReport ? (
            <div className="py-16 text-center text-xs text-slate-500 dark:text-slate-400">
              Select a saved analysis to inspect structured fields, Original vs Translated text, verification notices, and export options.
            </div>
          ) : (
            <div
              dir={getLanguageMeta(activeReport.outputLanguage as LanguageCode).dir}
              className="space-y-4 text-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {activeReport.title}
                  </h2>
                  <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {activeReport.domain} · {activeReport.modality} · {activeReport.latencyMs} ms ·{' '}
                    {new Date(activeReport.createdAt).toLocaleString()}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 no-print">
                  <button
                    type="button"
                    onClick={() => handleExportAnalysisJson(activeReport)}
                    className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                  >
                    <FileJson className="w-3.5 h-3.5" />
                    {t.common.exportJson}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportAnalysisMarkdown(activeReport)}
                    className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    .MD
                  </button>
                </div>
              </div>

              <div className="p-3 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">
                <strong>Verification ({activeReport.result.evidenceAndReferences.verificationStatus}):</strong>{' '}
                {activeReport.result.evidenceAndReferences.verificationNotice}
              </div>

              <div>
                <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  {t.sections.understanding}
                </h3>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  {activeReport.result.understanding.summary}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 min-w-0">
                  <div className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    ORIGINAL ({activeReport.inputLanguage})
                  </div>
                  <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">
                    {activeReport.result.aiAnalysis.originalLanguageText}
                  </p>
                </div>
                <div className="p-3 rounded bg-blue-50/40 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 min-w-0">
                  <div className="font-mono text-[11px] font-semibold text-blue-700 dark:text-blue-400 mb-1">
                    TRANSLATED ({activeReport.outputLanguage})
                  </div>
                  <p className="text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words">
                    {activeReport.result.aiAnalysis.translatedOutput ||
                      activeReport.result.aiAnalysis.responseText}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Recommended Actions ({activeReport.result.recommendedActions.actions.length}):
                  </span>{' '}
                  <span className="text-slate-600 dark:text-slate-300">
                    {activeReport.result.recommendedActions.actions.join(' · ')}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={activeReport.userApprovedAction}
                  onClick={() => onApproveAction(activeReport.id)}
                  className={`px-3 py-1.5 rounded font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                    activeReport.userApprovedAction
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-900 dark:bg-blue-600 text-white'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {activeReport.userApprovedAction ? t.common.approved : t.common.approveAction}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Side-by-Side Comparison Matrix */}
      {comparePair.length === 2 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Columns className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Side-by-Side Analysis Comparison
            </h2>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Clear Selection
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {comparePair.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2"
              >
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {item.title}
                </div>
                <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {item.domain} · {item.result.evidenceAndReferences.verificationStatus} ·{' '}
                  {item.result.confidenceAndLimitations.confidenceLevel}
                </div>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed break-words">
                  {item.result.aiAnalysis.responseText}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
