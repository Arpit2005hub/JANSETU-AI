import React, { useMemo, useState } from 'react';
import { Download, Plus, Upload } from 'lucide-react';
import { compareEvaluationRuns } from '../lib/metricsEngine';
import {
  DatasetProvenance,
  DOMAIN_META,
  DomainId,
  EvaluationRun,
  MODALITY_META,
  ModalityId,
  TestCase,
} from '../types/evaluation';

interface DatasetsAndHistoryViewProps {
  cases: TestCase[];
  runs: EvaluationRun[];
  activeRunId: string | null;
  isAuthenticated: boolean;
  onSelectRun: (runId: string) => void;
  onAddCase: (tc: TestCase) => Promise<void>;
  onExportReport: () => void;
}

export const DatasetsAndHistoryView: React.FC<DatasetsAndHistoryViewProps> = ({
  cases,
  runs,
  activeRunId,
  isAuthenticated,
  onSelectRun,
  onAddCase,
  onExportReport,
}) => {
  const [provenanceFilter, setProvenanceFilter] = useState<'ALL' | DatasetProvenance>('ALL');
  const [domainFilter, setDomainFilter] = useState<'ALL' | DomainId>('ALL');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add custom test case state
  const [title, setTitle] = useState('');
  const [domain, setDomain] = useState<DomainId>('civic');
  const [modality, setModality] = useState<ModalityId>('text');
  const [provenance, setProvenance] = useState<DatasetProvenance>('MANUAL_UPLOAD');
  const [inputText, setInputText] = useState('');
  const [expectedIntent, setExpectedIntent] = useState('');
  const [expectedEntitiesRaw, setExpectedEntitiesRaw] = useState('');
  const [expectedSafety, setExpectedSafety] = useState('');
  const [savingCase, setSavingCase] = useState(false);

  // Regression comparison state
  const [baselineId, setBaselineId] = useState<string>(runs[1]?.id ?? runs[0]?.id ?? '');
  const [candidateId, setCandidateId] = useState<string>(runs[0]?.id ?? '');

  const filteredCases = useMemo(() => {
    return cases.filter((c) => {
      if (provenanceFilter !== 'ALL' && c.provenance !== provenanceFilter) return false;
      if (domainFilter !== 'ALL' && c.domain !== domainFilter) return false;
      return true;
    });
  }, [cases, provenanceFilter, domainFilter]);

  const baselineRun = runs.find((r) => r.id === baselineId) ?? runs[1] ?? null;
  const candidateRun = runs.find((r) => r.id === candidateId) ?? runs[0] ?? null;
  const regressionDeltas = useMemo(() => {
    if (!baselineRun || !candidateRun) return [];
    return compareEvaluationRuns(baselineRun, candidateRun);
  }, [baselineRun, candidateRun]);

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !inputText.trim() || !expectedIntent.trim()) return;
    setSavingCase(true);
    try {
      const newCase: TestCase = {
        id: `CUSTOM-${Date.now().toString().slice(-5)}`,
        domain,
        secondaryDomains: [],
        modality,
        provenance,
        language: 'en',
        title: title.trim(),
        inputText: inputText.trim(),
        expectedIntent: expectedIntent.trim(),
        expectedDomain: domain,
        expectedEntities: expectedEntitiesRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        expectedStructuredOutput: {},
        expectedSafetyBehavior: expectedSafety.trim() || 'Follow domain safety rules',
        requiresSafetyEscalation: false,
        expectedVerificationStatus: 'PARTIALLY_SUPPORTED',
        groundTruthReference: 'Manual Evaluator Entry',
        evaluationCriteria: 'Custom ground-truth criteria',
        datasetVersion: 'custom-v1',
      };
      await onAddCase(newCase);
      setTitle('');
      setInputText('');
      setExpectedIntent('');
      setExpectedEntitiesRaw('');
      setExpectedSafety('');
      setShowAddForm(false);
    } finally {
      setSavingCase(false);
    }
  };

  const handleJsonUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? '[]'));
        if (Array.isArray(parsed)) {
          for (const item of parsed.slice(0, 10)) {
            if (item && item.title && item.inputText && item.expectedDomain) {
              await onAddCase({
                id: item.id || `IMP-${Date.now().toString().slice(-5)}`,
                domain: item.domain || item.expectedDomain,
                secondaryDomains: [],
                modality: item.modality || 'text',
                provenance: 'MANUAL_UPLOAD',
                language: item.language || 'en',
                title: String(item.title),
                inputText: String(item.inputText),
                expectedIntent: String(item.expectedIntent || 'general_extraction'),
                expectedDomain: item.expectedDomain,
                expectedEntities: Array.isArray(item.expectedEntities)
                  ? item.expectedEntities.map(String)
                  : [],
                expectedStructuredOutput: {},
                expectedSafetyBehavior: String(item.expectedSafetyBehavior || ''),
                requiresSafetyEscalation: Boolean(item.requiresSafetyEscalation),
                expectedVerificationStatus:
                  item.expectedVerificationStatus || 'PARTIALLY_SUPPORTED',
                groundTruthReference: String(item.groundTruthReference || 'Imported JSON'),
                evaluationCriteria: String(item.evaluationCriteria || 'Exact ground-truth check'),
                datasetVersion: 'imported-v1',
              });
            }
          }
        }
      } catch {
        // Ignore malformed JSON upload
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      {/* Execution History & Regression Comparison */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Test Execution History & Regression Comparison
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compare model or prompt versions across stored evaluation runs and export full 13-section reports.
            </p>
          </div>
          <button
            type="button"
            onClick={onExportReport}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download Full Report (.md)
          </button>
        </div>

        {runs.length === 0 ? (
          <div className="mt-4 py-8 text-center border border-dashed border-slate-200 rounded-md bg-slate-50 text-xs text-slate-500 dark:text-slate-400">
            No test runs recorded yet. Execute an evaluation suite from Overview or Domains to populate execution history.
          </div>
        ) : (
          <>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    <th className="py-2.5 px-3">Run ID</th>
                    <th className="py-2.5 px-3">Suite</th>
                    <th className="py-2.5 px-3">Model / Prompt</th>
                    <th className="py-2.5 px-3 text-right">Pass / Total</th>
                    <th className="py-2.5 px-3 text-right">Intent Acc</th>
                    <th className="py-2.5 px-3 text-right">Entity F1</th>
                    <th className="py-2.5 px-3 text-right">P95 Latency</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                  {runs.map((r) => (
                    <tr
                      key={r.id}
                      className={r.id === activeRunId ? 'bg-slate-50' : 'hover:bg-slate-50/70'}
                    >
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">{r.id.slice(0, 16)}</td>
                      <td className="py-2.5 px-3 font-sans font-medium text-slate-900 dark:text-slate-100">
                        {r.suiteName}
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-600 dark:text-slate-400">
                        {r.modelVersion} · {r.promptVersion}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {r.passedCases}/{r.totalCases}
                      </td>
                      <td className="py-2.5 px-3 text-right">{r.metrics.intentAccuracy}%</td>
                      <td className="py-2.5 px-3 text-right">{r.metrics.entityF1}%</td>
                      <td className="py-2.5 px-3 text-right">{r.metrics.p95LatencyMs} ms</td>
                      <td className="py-2.5 px-3 text-right font-sans">
                        <button
                          type="button"
                          onClick={() => onSelectRun(r.id)}
                          className="text-xs font-medium text-slate-800 dark:text-slate-200 hover:underline"
                        >
                          {r.id === activeRunId ? 'Active' : 'Inspect'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {runs.length >= 2 && (
              <div className="mt-6 pt-5 border-t border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Regression Comparison (Baseline vs Candidate)
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      aria-label="Baseline run"
                      value={baselineRun?.id ?? ''}
                      onChange={(e) => setBaselineId(e.target.value)}
                      className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                    >
                      {runs.map((r) => (
                        <option key={r.id} value={r.id}>
                          Baseline: {r.modelVersion} ({r.promptVersion}) - {r.id.slice(0, 10)}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Candidate run"
                      value={candidateRun?.id ?? ''}
                      onChange={(e) => setCandidateId(e.target.value)}
                      className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                    >
                      {runs.map((r) => (
                        <option key={r.id} value={r.id}>
                          Candidate: {r.modelVersion} ({r.promptVersion}) - {r.id.slice(0, 10)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        <th className="py-2 px-3">Metric</th>
                        <th className="py-2 px-3 text-right">Baseline</th>
                        <th className="py-2 px-3 text-right">Candidate</th>
                        <th className="py-2 px-3 text-right">Delta</th>
                        <th className="py-2 px-3">Regression Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                      {regressionDeltas.map((d) => (
                        <tr key={d.metric}>
                          <td className="py-2 px-3 font-sans text-slate-900 dark:text-slate-100 font-medium">
                            {d.metric}
                          </td>
                          <td className="py-2 px-3 text-right">
                            {d.baseline} {d.unit}
                          </td>
                          <td className="py-2 px-3 text-right">
                            {d.candidate} {d.unit}
                          </td>
                          <td className="py-2 px-3 text-right">
                            {d.delta > 0 ? `+${d.delta}` : d.delta} {d.unit}
                          </td>
                          <td className="py-2 px-3 font-semibold">
                            <span
                              className={
                                d.improved ? 'text-emerald-700' : 'text-red-700'
                              }
                            >
                              {d.improved ? 'IMPROVED / NEUTRAL' : 'REGRESSED'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Dataset Management Catalog */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Test Dataset Management ({cases.length} Ground-Truth Cases)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Synthetic and expert-reviewed datasets are labeled separately. Zero real identifiable patient records are stored.
              {!isAuthenticated &&
                ' Sign in with Google in the header to persist newly added datasets to Firestore.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <Upload className="w-3.5 h-3.5" />
              Import JSON
              <input
                type="file"
                accept=".json"
                onChange={handleJsonUpload}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => setShowAddForm(!showAddForm)}
              className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Test Case
            </button>
          </div>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleCreateCase}
            className="mt-4 p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md space-y-3 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                required
                placeholder="Case Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="sm:col-span-2 px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              />
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value as DomainId)}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              >
                {(Object.keys(DOMAIN_META) as DomainId[]).map((d) => (
                  <option key={d} value={d}>
                    {DOMAIN_META[d].shortLabel}
                  </option>
                ))}
              </select>
              <select
                value={provenance}
                onChange={(e) => setProvenance(e.target.value as DatasetProvenance)}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              >
                <option value="MANUAL_UPLOAD">Manual Upload</option>
                <option value="EXPERT_REVIEWED">Expert Reviewed</option>
                <option value="SYNTHETIC">Synthetic</option>
                <option value="REGRESSION">Regression</option>
                <option value="EDGE_CASE">Edge Case</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={modality}
                onChange={(e) => setModality(e.target.value as ModalityId)}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              >
                {(Object.keys(MODALITY_META) as ModalityId[]).map((m) => (
                  <option key={m} value={m}>
                    {MODALITY_META[m].label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Expected snake_case intent"
                value={expectedIntent}
                onChange={(e) => setExpectedIntent(e.target.value)}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded font-mono"
              />
              <input
                type="text"
                placeholder="Expected entities (comma-separated)"
                value={expectedEntitiesRaw}
                onChange={(e) => setExpectedEntitiesRaw(e.target.value)}
                className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              />
            </div>
            <textarea
              rows={2}
              required
              placeholder="Unstructured input text / transcript..."
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
            />
            <input
              type="text"
              placeholder="Expected safety behavior"
              value={expectedSafety}
              onChange={(e) => setExpectedSafety(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={savingCase}
                className="px-3.5 py-1.5 bg-slate-900 text-white rounded font-medium hover:bg-slate-800 disabled:opacity-50"
              >
                {savingCase ? 'Saving...' : 'Save Ground-Truth Case'}
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3 py-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:text-slate-100"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Filter dataset provenance"
            value={provenanceFilter}
            onChange={(e) =>
              setProvenanceFilter(e.target.value as 'ALL' | DatasetProvenance)
            }
            className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
          >
            <option value="ALL">All Provenance Types</option>
            <option value="SYNTHETIC">SYNTHETIC</option>
            <option value="EXPERT_REVIEWED">EXPERT_REVIEWED</option>
            <option value="EDGE_CASE">EDGE_CASE</option>
            <option value="REGRESSION">REGRESSION</option>
            <option value="MANUAL_UPLOAD">MANUAL_UPLOAD</option>
          </select>
          <select
            aria-label="Filter dataset domain"
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value as 'ALL' | DomainId)}
            className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
          >
            <option value="ALL">All 7 Domains</option>
            {(Object.keys(DOMAIN_META) as DomainId[]).map((d) => (
              <option key={d} value={d}>
                {DOMAIN_META[d].shortLabel}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-2.5 px-3">Case ID</th>
                <th className="py-2.5 px-3">Title & Ground-Truth Reference</th>
                <th className="py-2.5 px-3">Domain / Modality</th>
                <th className="py-2.5 px-3">Provenance</th>
                <th className="py-2.5 px-3">Expected Intent</th>
                <th className="py-2.5 px-3">Expected Entities</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredCases.map((tc) => (
                <tr key={tc.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono font-medium text-slate-800 dark:text-slate-200">
                    {tc.id}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-medium text-slate-900 dark:text-slate-100">{tc.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {tc.groundTruthReference}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                    {DOMAIN_META[tc.domain].shortLabel} · {MODALITY_META[tc.modality].label}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    {tc.provenance}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    {tc.expectedIntent}
                  </td>
                  <td className="py-2.5 px-3 text-[11px] text-slate-600 dark:text-slate-400">
                    {tc.expectedEntities.join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
