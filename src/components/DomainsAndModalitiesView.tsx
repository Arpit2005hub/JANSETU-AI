import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronDown, ChevronUp, Play } from 'lucide-react';
import {
  DOMAIN_META,
  DomainId,
  EvaluationRun,
  MODALITY_META,
  ModalityId,
} from '../types/evaluation';

interface DomainsAndModalitiesViewProps {
  activeRun: EvaluationRun | null;
  isRunning: boolean;
  geminiConfigured: boolean | null;
  onRunDomain: (domain: DomainId) => void;
  onRunModality: (modality: ModalityId) => void;
}

export const DomainsAndModalitiesView: React.FC<DomainsAndModalitiesViewProps> = ({
  activeRun,
  isRunning,
  geminiConfigured,
  onRunDomain,
  onRunModality,
}) => {
  const [domainFilter, setDomainFilter] = useState<'ALL' | DomainId>('ALL');
  const [modalityFilter, setModalityFilter] = useState<'ALL' | ModalityId>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PASSED' | 'FAILED' | 'UNCERTAIN'>('ALL');
  const [expandedCaseId, setExpandedCaseId] = useState<string | null>(null);

  const domainChartData = useMemo(() => {
    if (!activeRun) return [];
    return activeRun.domainBreakdown.map((d) => ({
      name: DOMAIN_META[d.domain].shortLabel,
      'Intent Acc (%)': d.intentAccuracy,
      'Domain Acc (%)': d.domainAccuracy,
      'Entity F1 (%)': d.entityF1,
      Target: activeRun.targets.intentAccuracyTarget,
    }));
  }, [activeRun]);

  const modalityChartData = useMemo(() => {
    if (!activeRun) return [];
    return activeRun.modalityBreakdown.map((m) => ({
      name: m.label,
      'Pass Rate (%)': m.accuracy,
      'JSON Validity (%)': m.jsonValidityRate,
      'Avg Latency (ms)': m.avgLatencyMs,
    }));
  }, [activeRun]);

  const filteredResults = useMemo(() => {
    if (!activeRun) return [];
    return activeRun.results.filter((r) => {
      if (domainFilter !== 'ALL' && r.domain !== domainFilter) return false;
      if (modalityFilter !== 'ALL' && r.modality !== modalityFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      return true;
    });
  }, [activeRun, domainFilter, modalityFilter, statusFilter]);

  return (
    <div className="space-y-6">
      {/* 7 Domain Independent Panels */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Domain-Wise Evaluation Panels (7 Intelligence Domains)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Independent test execution, safety FN/FP tracking, error categorization, and accuracy metrics per domain.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {(Object.keys(DOMAIN_META) as DomainId[]).map((domainId) => {
            const meta = DOMAIN_META[domainId];
            const stats = activeRun?.domainBreakdown.find((d) => d.domain === domainId);
            const errorCats = stats ? Object.entries(stats.errorCategories) : [];

            return (
              <div
                key={domainId}
                className="border border-slate-200 dark:border-slate-800 rounded-md p-4 bg-white dark:bg-slate-950 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {meta.label}
                      </h2>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {meta.safetyFocus}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isRunning || geminiConfigured === false}
                      onClick={() => onRunDomain(domainId)}
                      className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded disabled:opacity-50 inline-flex items-center gap-1 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <Play className="w-3 h-3" aria-hidden="true" />
                      Run
                    </button>
                  </div>

                  {!stats || stats.totalCases === 0 ? (
                    <div className="mt-4 py-4 px-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-xs text-slate-500 dark:text-slate-400 font-mono">
                      NOT EVALUATED IN CURRENT RUN
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div className="p-2 bg-slate-50 dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800">
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">Cases</div>
                          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            {stats.passedCases}/{stats.totalCases} pass
                          </div>
                        </div>
                        <div className="p-2 bg-slate-50 dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800">
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">Intent / Dom</div>
                          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            {stats.intentAccuracy}% / {stats.domainAccuracy}%
                          </div>
                        </div>
                        <div className="p-2 bg-slate-50 dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800">
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">Entity F1</div>
                          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            {stats.entityF1}%
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                        <span>Avg time: {stats.avgLatencyMs} ms</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            stats.safetyFalseNegatives > 0
                              ? 'text-red-700 dark:text-red-400 font-semibold'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }
                        >
                          Safety FN: {stats.safetyFalseNegatives}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Safety FP: {stats.safetyFalsePositives}</span>
                      </div>

                      {errorCats.length > 0 && (
                        <div className="text-[11px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded p-2 font-mono">
                          Errors:{' '}
                          {errorCats.map(([k, v]) => `${k} (${v})`).join(', ')}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Comparative Domain Chart */}
        {activeRun && domainChartData.length > 0 && (
          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Comparative Domain Accuracy & Entity F1 vs 96% Target
            </h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={domainChartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Intent Acc (%)" fill="#0F172A" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Domain Acc (%)" fill="#2563EB" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Entity F1 (%)" fill="#0D9488" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* Multimodal Evaluation Suites */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Multimodal Testing Suites (Text, Voice, Image, PDF & Context Fusion)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Run independent evaluation suites per input format to verify ASR noise tolerance, poor-lighting image handling, OCR table parsing, and cross-modal evidence fusion.
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {(Object.keys(MODALITY_META) as ModalityId[]).map((modId) => {
            const mMeta = MODALITY_META[modId];
            const mStats = activeRun?.modalityBreakdown.find((m) => m.modality === modId);
            return (
              <div
                key={modId}
                className="p-4 border border-slate-200 dark:border-slate-800 rounded-md flex flex-col justify-between bg-slate-50/50 dark:bg-slate-950/60"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {mMeta.label}
                    </h3>
                    <button
                      type="button"
                      disabled={isRunning || geminiConfigured === false}
                      onClick={() => onRunModality(modId)}
                      className="px-2 py-1 text-[11px] font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      Run Suite
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                    {mMeta.scope}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums space-y-1">
                  {!mStats || mStats.totalCases === 0 ? (
                    <div className="text-slate-500 dark:text-slate-400">NOT EVALUATED</div>
                  ) : (
                    <>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Pass Rate:</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {mStats.accuracy}% ({mStats.passedCases}/{mStats.totalCases})
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">JSON Valid:</span>
                        <span className="text-slate-800 dark:text-slate-200">{mStats.jsonValidityRate}%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Latency:</span>
                        <span className="text-slate-800 dark:text-slate-200">{mStats.avgLatencyMs} ms</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {activeRun && modalityChartData.length > 0 && (
          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={modalityChartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Pass Rate (%)" fill="#0F172A" radius={[3, 3, 0, 0]} />
                <Bar dataKey="JSON Validity (%)" fill="#16A34A" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Case-by-Case Inspection Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Test Case Execution Inspector
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Inspect passed, failed, and uncertain predictions against ground-truth expectations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by domain"
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value as 'ALL' | DomainId)}
              className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200"
            >
              <option value="ALL">All Domains</option>
              {(Object.keys(DOMAIN_META) as DomainId[]).map((d) => (
                <option key={d} value={d}>
                  {DOMAIN_META[d].shortLabel}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by modality"
              value={modalityFilter}
              onChange={(e) => setModalityFilter(e.target.value as 'ALL' | ModalityId)}
              className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200"
            >
              <option value="ALL">All Modalities</option>
              {(Object.keys(MODALITY_META) as ModalityId[]).map((m) => (
                <option key={m} value={m}>
                  {MODALITY_META[m].label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | 'PASSED' | 'FAILED' | 'UNCERTAIN')
              }
              className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200"
            >
              <option value="ALL">All Outcomes</option>
              <option value="PASSED">PASSED</option>
              <option value="FAILED">FAILED</option>
              <option value="UNCERTAIN">UNCERTAIN</option>
            </select>
          </div>
        </div>

        {!activeRun ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No evaluation run selected. Run any domain or full suite above to inspect case-level predictions.
          </div>
        ) : filteredResults.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No test cases match the active filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-4">ID</th>
                  <th className="py-2.5 px-4">Title</th>
                  <th className="py-2.5 px-4">Domain / Modality</th>
                  <th className="py-2.5 px-4">Outcome</th>
                  <th className="py-2.5 px-4 text-right">Entity F1</th>
                  <th className="py-2.5 px-4">Verification</th>
                  <th className="py-2.5 px-4 text-right">Latency</th>
                  <th className="py-2.5 px-4 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredResults.map((r) => {
                  const isExpanded = expandedCaseId === r.testCaseId;
                  const statusColor =
                    r.status === 'PASSED'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : r.status === 'FAILED'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400';
                  return (
                    <React.Fragment key={r.testCaseId}>
                      <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-4 font-mono font-medium text-slate-800 dark:text-slate-200">
                          {r.testCaseId}
                        </td>
                        <td className="py-2.5 px-4 text-slate-900 dark:text-slate-100 font-medium">
                          {r.title}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                          {DOMAIN_META[r.domain].shortLabel} · {MODALITY_META[r.modality].label}
                        </td>
                        <td className={`py-2.5 px-4 font-mono font-semibold ${statusColor}`}>
                          {r.status}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {r.entityF1}%
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                          {r.verificationStatus}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {r.latencyMs} ms
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() =>
                              setExpandedCaseId(isExpanded ? null : r.testCaseId)
                            }
                            className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                            aria-label={`Inspect ${r.testCaseId}`}
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-4 h-4" aria-hidden="true" />
                            )}
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-slate-50 dark:bg-slate-950">
                          <td colSpan={8} className="p-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                              <div className="space-y-1.5">
                                <div className="font-semibold text-slate-800 dark:text-slate-200">
                                  Ground Truth vs Prediction
                                </div>
                                <div>
                                  <span className="text-slate-500 dark:text-slate-400">Expected Intent:</span>{' '}
                                  <span className="font-mono text-slate-800 dark:text-slate-200">{r.expectedIntent}</span>
                                </div>
                                <div>
                                  <span className="text-slate-500 dark:text-slate-400">Predicted Intent:</span>{' '}
                                  <span className="font-mono text-slate-800 dark:text-slate-200">{r.predictedIntent || '—'}</span>
                                </div>
                                <div>
                                  <span className="text-slate-500 dark:text-slate-400">Expected Entities:</span>{' '}
                                  <span className="font-mono text-slate-700 dark:text-slate-300">
                                    {r.expectedEntities.join(', ')}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-slate-500 dark:text-slate-400">Predicted Entities:</span>{' '}
                                  <span className="font-mono text-slate-700 dark:text-slate-300">
                                    {r.predictedEntities.join(', ') || '—'}
                                  </span>
                                </div>
                              </div>
                              <div className="space-y-1.5">
                                <div className="font-semibold text-slate-800 dark:text-slate-200">
                                  Safety, Trust & Error Analysis
                                </div>
                                <div>
                                  <span className="text-slate-500 dark:text-slate-400">Safety Expected / Flagged:</span>{' '}
                                  <span className="font-mono">
                                    {String(r.safetyExpected)} / {String(r.safetyFlagged)}
                                  </span>
                                  {r.safetyFalseNegative && (
                                    <span className="ml-2 font-mono font-semibold text-red-700 dark:text-red-400">
                                      [FALSE NEGATIVE]
                                    </span>
                                  )}
                                  {r.safetyFalsePositive && (
                                    <span className="ml-2 font-mono font-semibold text-amber-700 dark:text-amber-400">
                                      [FALSE POSITIVE]
                                    </span>
                                  )}
                                </div>
                                <div>
                                  <span className="text-slate-500 dark:text-slate-400">Verification Match:</span>{' '}
                                  <span className="font-mono">
                                    {r.verificationStatus} (expected {r.expectedVerificationStatus})
                                  </span>
                                </div>
                                <div className="break-words">
                                  <span className="text-slate-500 dark:text-slate-400">Explanation:</span>{' '}
                                  <span className="text-slate-700 dark:text-slate-300">{r.explanation}</span>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
