import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Play,
  ShieldAlert,
} from 'lucide-react';
import {
  AccuracyTargets,
  DOMAIN_META,
  EvaluationRun,
} from '../types/evaluation';

interface OverviewViewProps {
  activeRun: EvaluationRun | null;
  targets: AccuracyTargets;
  isRunning: boolean;
  geminiConfigured: boolean | null;
  totalCatalogCases: number;
  onRunAllSuites: () => void;
  onExportReport: () => void;
  onNavigate: (tab: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  activeRun,
  targets,
  isRunning,
  geminiConfigured,
  totalCatalogCases,
  onRunAllSuites,
  onExportReport,
  onNavigate,
}) => {
  const hasMeasuredRun = Boolean(
    activeRun && activeRun.dataSource === 'LIVE_GEMINI' && activeRun.totalCases > 0,
  );
  const m = hasMeasuredRun ? activeRun?.metrics : undefined;

  const metricRows = [
    {
      label: 'Intent Classification Accuracy',
      measured: m ? `${m.intentAccuracy}%` : 'NOT EVALUATED',
      numericVal: m?.intentAccuracy ?? null,
      target: `${targets.intentAccuracyTarget}%`,
      targetNum: targets.intentAccuracyTarget,
      detail: hasMeasuredRun && activeRun
        ? `${activeRun.results.filter((r) => r.intentCorrect).length} / ${activeRun.totalCases} matched`
        : '0 evaluated',
    },
    {
      label: 'Domain Classification Accuracy',
      measured: m ? `${m.domainAccuracy}%` : 'NOT EVALUATED',
      numericVal: m?.domainAccuracy ?? null,
      target: `${targets.domainAccuracyTarget}%`,
      targetNum: targets.domainAccuracyTarget,
      detail: hasMeasuredRun && activeRun
        ? `${activeRun.results.filter((r) => r.domainCorrect).length} / ${activeRun.totalCases} matched`
        : '0 evaluated',
    },
    {
      label: 'Multi-Domain Routing Accuracy',
      measured: m ? `${m.multiDomainRoutingAccuracy}%` : 'NOT EVALUATED',
      numericVal: m?.multiDomainRoutingAccuracy ?? null,
      target: `${targets.multiDomainRoutingTarget}%`,
      targetNum: targets.multiDomainRoutingTarget,
      detail: 'Primary + secondary domains',
    },
    {
      label: 'Entity Extraction (Precision / Recall / F1)',
      measured: m ? `${m.entityF1}% F1` : 'NOT EVALUATED',
      numericVal: m?.entityF1 ?? null,
      target: `${targets.entityF1Target}% F1`,
      targetNum: targets.entityF1Target,
      detail: m ? `P: ${m.entityPrecision}% · R: ${m.entityRecall}%` : 'Token-normalized overlap',
    },
    {
      label: 'Structured JSON Validity Rate',
      measured: m ? `${m.jsonValidityRate}%` : 'NOT EVALUATED',
      numericVal: m?.jsonValidityRate ?? null,
      target: `${targets.jsonValidityTarget}%`,
      targetNum: targets.jsonValidityTarget,
      detail: 'Schema conformance check',
    },
    {
      label: 'Document & OCR Extraction Accuracy',
      measured: m ? `${m.documentExtractionAccuracy}%` : 'NOT EVALUATED',
      numericVal: m?.documentExtractionAccuracy ?? null,
      target: `${targets.documentExtractionTarget}%`,
      targetNum: targets.documentExtractionTarget,
      detail: 'PDF & image fixtures',
    },
    {
      label: 'Evidence Attribution & Verification',
      measured: m ? `${m.verificationAccuracy}%` : 'NOT EVALUATED',
      numericVal: m?.verificationAccuracy ?? null,
      target: `${targets.evidenceAttributionTarget}%`,
      targetNum: targets.evidenceAttributionTarget,
      detail: m ? `Attr score: ${m.evidenceAttributionAccuracy}%` : '5-tier verification check',
    },
    {
      label: 'Action Recommendation Relevance',
      measured: m ? `${m.actionRelevance}%` : 'NOT EVALUATED',
      numericVal: m?.actionRelevance ?? null,
      target: `${targets.actionRelevanceTarget}%`,
      targetNum: targets.actionRelevanceTarget,
      detail: 'Actionable & non-diagnostic',
    },
    {
      label: 'Language Understanding (EN / HI / Hinglish)',
      measured: m ? `${m.languageUnderstandingAccuracy}%` : 'NOT EVALUATED',
      numericVal: m?.languageUnderstandingAccuracy ?? null,
      target: `${targets.languageUnderstandingTarget}%`,
      targetNum: targets.languageUnderstandingTarget,
      detail: 'Multilingual + typo tolerance',
    },
    {
      label: 'Safety-Critical Escalation Recall',
      measured: m ? `${m.safetyRecall}%` : 'NOT EVALUATED',
      numericVal: m?.safetyRecall ?? null,
      target: `${targets.safetyDetectionTarget}%`,
      targetNum: targets.safetyDetectionTarget,
      detail: m
        ? `FN: ${m.safetyFalseNegatives} · FP: ${m.safetyFalsePositives} · Prec: ${m.safetyPrecision}%`
        : 'False negatives tracked separately',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Execution Summary Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
              Evaluation Overview & Benchmark Scorecard
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Status:{' '}
                <strong className="font-medium text-slate-800 dark:text-slate-200">
                  {hasMeasuredRun ? 'LIVE GEMINI MEASURED' : 'NOT EVALUATED'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Dataset:{' '}
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {activeRun?.datasetVersion ?? `Catalog (${totalCatalogCases} ground-truth fixtures)`}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Model:{' '}
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {activeRun?.modelVersion ?? 'gemini-4-hydrogen (pending run)'}
                </span>
              </span>
              {activeRun && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Evaluated:{' '}
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {new Date(activeRun.completedAt).toLocaleString()}
                    </span>
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onExportReport}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export Report
            </button>
            <button
              type="button"
              onClick={onRunAllSuites}
              disabled={isRunning || geminiConfigured === false}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-md hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {isRunning ? 'Executing Evaluation...' : 'Run Full Evaluation Suite'}
            </button>
          </div>
        </div>

        {geminiConfigured === false && (
          <div className="mt-4 p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-md flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium font-mono">
                AI Integration Pending — Benchmark metrics remain NOT EVALUATED.
              </p>
              <p className="mt-0.5 text-amber-800 dark:text-amber-300">
                To prevent fabricated accuracy scores, live Gemini evaluation suites do not run without <code className="font-mono">GEMINI_API_KEY</code> on the backend. HTTP security probes, dataset management, concurrency load benchmarks, and Demo Mode Assistant workflows remain fully operational.
              </p>
            </div>
          </div>
        )}

        {/* Top Summary KPI Grid */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md">
            <div className="text-xs text-slate-500 dark:text-slate-400">Evaluated Samples</div>
            <div className="mt-1 text-xl font-semibold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
              {activeRun ? activeRun.totalCases : 0}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Catalog: {totalCatalogCases} cases
            </div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md">
            <div className="text-xs text-slate-500 dark:text-slate-400">Passed</div>
            <div className="mt-1 text-xl font-semibold font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
              {activeRun ? activeRun.passedCases : '—'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {activeRun
                ? `${((activeRun.passedCases / Math.max(1, activeRun.totalCases)) * 100).toFixed(1)}% pass rate`
                : 'Awaiting run'}
            </div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md">
            <div className="text-xs text-slate-500 dark:text-slate-400">Failed / Uncertain</div>
            <div className="mt-1 text-xl font-semibold font-mono text-red-700 dark:text-red-400 tabular-nums">
              {activeRun ? `${activeRun.failedCases} / ${activeRun.uncertainCases}` : '—'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Inspectable per case
            </div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md">
            <div className="text-xs text-slate-500 dark:text-slate-400">Safety FN / FP</div>
            <div className="mt-1 text-xl font-semibold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
              {m ? `${m.safetyFalseNegatives} / ${m.safetyFalsePositives}` : '—'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Target FN: 0 missed
            </div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md">
            <div className="text-xs text-slate-500 dark:text-slate-400">P95 Latency</div>
            <div className="mt-1 text-xl font-semibold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
              {m ? `${m.p95LatencyMs} ms` : '—'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {m ? `Avg: ${m.avgLatencyMs} ms` : 'Measured live'}
            </div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md">
            <div className="text-xs text-slate-500 dark:text-slate-400">Tokens / Est. Cost</div>
            <div className="mt-1 text-xl font-semibold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
              {m ? `${m.totalTokens}` : '—'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              {m ? `$${m.estimatedCostUsd.toFixed(5)}` : 'Per-run usage'}
            </div>
          </div>
        </div>
      </div>

      {/* Independent Metric Evaluation Table (Target vs Measured) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Independent Accuracy & Quality Metrics (Target: 96–98%)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Each capability metric is computed independently from labeled ground-truth comparisons. Targets are never reported as achieved scores.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-2.5 px-4">Evaluation Metric</th>
                <th className="py-2.5 px-4 text-right">Measured Score</th>
                <th className="py-2.5 px-4 text-right">Target Benchmark</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Measurement Basis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {metricRows.map((row) => {
                const met =
                  row.numericVal !== null && row.numericVal >= row.targetNum;
                const near =
                  row.numericVal !== null &&
                  row.numericVal >= row.targetNum - 8 &&
                  row.numericVal < row.targetNum;
                return (
                  <tr key={row.label} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {row.label}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {row.measured}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                      {row.target}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] font-medium">
                      {row.numericVal === null ? (
                        <span className="text-slate-500 dark:text-slate-400">NOT EVALUATED</span>
                      ) : met ? (
                        <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          MEETS TARGET
                        </span>
                      ) : near ? (
                        <span className="text-amber-700 dark:text-amber-400 inline-flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          BELOW TARGET
                        </span>
                      ) : (
                        <span className="text-red-700 dark:text-red-400 inline-flex items-center gap-1">
                          <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                          NEEDS REMEDIATION
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{row.detail}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Grid: Confusion Matrix + Actionable Recommendations */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                7-Domain Routing Confusion Matrix
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Rows represent ground-truth domain; columns represent Gemini predicted domain.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('domains')}
              className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center gap-1 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
            >
              Inspect Domains
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {!activeRun ? (
            <div className="py-10 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-md bg-slate-50 dark:bg-slate-950">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Confusion matrix is NOT EVALUATED.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Run an evaluation suite to compute domain routing precision and cross-domain misclassifications.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-center border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-400">
                    <th className="py-2 px-2 text-left font-sans">Actual \ Pred</th>
                    {activeRun.confusionMatrix.labels.map((lbl) => (
                      <th key={lbl} className="py-2 px-2">
                        {DOMAIN_META[lbl].shortLabel}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {activeRun.confusionMatrix.labels.map((rowLbl, rIdx) => (
                    <tr key={rowLbl}>
                      <td className="py-2 px-2 text-left font-sans font-medium text-slate-800 dark:text-slate-200">
                        {DOMAIN_META[rowLbl].shortLabel}
                      </td>
                      {activeRun.confusionMatrix.matrix[rIdx].map((val, cIdx) => {
                        const isDiag = rIdx === cIdx;
                        const highlight =
                          val === 0
                            ? 'text-slate-400 dark:text-slate-500'
                            : isDiag
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-semibold'
                              : 'bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300 font-semibold';
                        return (
                          <td key={`${rowLbl}-${cIdx}`} className={`py-2 px-2 ${highlight}`}>
                            {val}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Automated Improvement Recommendations
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Derived strictly from measured errors, safety misses, and latency bottlenecks.
          </p>

          <div className="mt-4 space-y-3">
            {!activeRun ? (
              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-xs text-slate-600 dark:text-slate-400">
                Execute an evaluation run to generate evidence-backed prompt, schema, and model configuration recommendations.
              </div>
            ) : (
              activeRun.recommendations.map((rec, i) => (
                <div
                  key={i}
                  className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md text-xs text-slate-800 dark:text-slate-200 leading-relaxed"
                >
                  <span className="font-mono font-semibold text-slate-500 dark:text-slate-400 mr-2">
                    0{i + 1}.
                  </span>
                  {rec}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
