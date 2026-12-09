import React, { useMemo, useState } from 'react';
import { DatasetsAndHistoryView } from './DatasetsAndHistoryView';
import { DomainsAndModalitiesView } from './DomainsAndModalitiesView';
import { OverviewView } from './OverviewView';
import { SecurityView } from './SecurityView';
import {
  DEFAULT_ACCURACY_TARGETS,
  DomainId,
  EvaluationRun,
  ModalityId,
  RunType,
  SecurityTestResult,
  TestCase,
} from '../types/evaluation';

interface EvaluationLabViewProps {
  activeRun: EvaluationRun | null;
  runs: EvaluationRun[];
  catalogCases: TestCase[];
  securityResults: SecurityTestResult[];
  isRunningEval: boolean;
  geminiConfigured: boolean | null;
  isAuthenticated: boolean;
  onExecuteEvaluation: (params: {
    suiteName: string;
    runType: RunType;
    domain?: DomainId;
    modality?: ModalityId;
  }) => void;
  onSelectRun: (runId: string) => void;
  onAddCase: (tc: TestCase) => Promise<void>;
  onUpdateSecurityResults: (res: SecurityTestResult[]) => void;
  onExportReport: () => void;
}

type EvalSubTab = 'scorecard' | 'domains' | 'security' | 'datasets';

export const EvaluationLabView: React.FC<EvaluationLabViewProps> = ({
  activeRun,
  runs,
  catalogCases,
  securityResults,
  isRunningEval,
  geminiConfigured,
  isAuthenticated,
  onExecuteEvaluation,
  onSelectRun,
  onAddCase,
  onUpdateSecurityResults,
  onExportReport,
}) => {
  const [subTab, setSubTab] = useState<EvalSubTab>('scorecard');

  const languageBreakdown = useMemo(() => {
    if (!activeRun) return [];
    const groups: Record<string, { total: number; passed: number; avgLangScore: number[] }> = {};
    for (const r of activeRun.results) {
      const refCase = catalogCases.find((c) => c.id === r.testCaseId);
      const langKey = refCase?.language ?? 'en';
      if (!groups[langKey]) {
        groups[langKey] = { total: 0, passed: 0, avgLangScore: [] };
      }
      groups[langKey].total += 1;
      if (r.status === 'PASSED') groups[langKey].passed += 1;
      groups[langKey].avgLangScore.push(r.languageScore);
    }
    return Object.entries(groups).map(([lang, stats]) => ({
      lang,
      total: stats.total,
      passed: stats.passed,
      avgScore: Number(
        (stats.avgLangScore.reduce((a, b) => a + b, 0) / Math.max(1, stats.avgLangScore.length)).toFixed(1),
      ),
    }));
  }, [activeRun, catalogCases]);

  const subTabs: Array<{ id: EvalSubTab; label: string }> = [
    { id: 'scorecard', label: 'Scorecard & Matrix' },
    { id: 'domains', label: 'Domains & Modalities' },
    { id: 'security', label: 'Security Probes (12)' },
    { id: 'datasets', label: 'Datasets & Regression' },
  ];

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Evaluation Lab sections" className="flex flex-wrap items-center gap-2">
          {subTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subTab === tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                subTab === tab.id
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          Ground-Truth Benchmark Engine (Target 96–98% kept strictly separate from measured)
        </div>
      </div>

      {subTab === 'scorecard' && (
        <div className="space-y-6">
          <OverviewView
            activeRun={activeRun}
            targets={DEFAULT_ACCURACY_TARGETS}
            isRunning={isRunningEval}
            geminiConfigured={geminiConfigured}
            totalCatalogCases={catalogCases.length}
            onRunAllSuites={() =>
              onExecuteEvaluation({
                suiteName: 'Full 7-Domain & Multimodal Suite',
                runType: 'ALL',
              })
            }
            onExportReport={onExportReport}
            onNavigate={() => setSubTab('domains')}
          />

          {/* Per-Language Evaluation Breakdown */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Language-Wise Evaluation Breakdown (English / Hindi / Hinglish / Multimodal)
            </h2>
            {!activeRun ? (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                NOT EVALUATED — Execute an evaluation run above to compute per-language accuracy from labeled ground-truth test cases.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                {languageBreakdown.map((item) => (
                  <div
                    key={item.lang}
                    className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                  >
                    <div className="font-mono text-[11px] uppercase text-slate-500 dark:text-slate-400">
                      {item.lang}
                    </div>
                    <div className="mt-1 text-lg font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {item.avgScore}%
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.passed} / {item.total} cases passed
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'domains' && (
        <DomainsAndModalitiesView
          activeRun={activeRun}
          isRunning={isRunningEval}
          geminiConfigured={geminiConfigured}
          onRunDomain={(domain) =>
            onExecuteEvaluation({
              suiteName: `Domain Suite: ${domain}`,
              runType: 'DOMAIN',
              domain,
            })
          }
          onRunModality={(modality) =>
            onExecuteEvaluation({
              suiteName: `Modality Suite: ${modality}`,
              runType: 'MULTIMODAL',
              modality,
            })
          }
        />
      )}

      {subTab === 'security' && (
        <SecurityView
          securityResults={securityResults}
          onUpdateSecurityResults={onUpdateSecurityResults}
        />
      )}

      {subTab === 'datasets' && (
        <DatasetsAndHistoryView
          cases={catalogCases}
          runs={runs}
          activeRunId={activeRun?.id ?? null}
          isAuthenticated={isAuthenticated}
          onSelectRun={onSelectRun}
          onAddCase={onAddCase}
          onExportReport={onExportReport}
        />
      )}
    </div>
  );
};
