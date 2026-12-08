import React, { useState } from 'react';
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
import { Play } from 'lucide-react';
import {
  DEFAULT_PERFORMANCE_TARGETS,
  EvaluationRun,
  PerformanceBenchmarkProfileResult,
  PerformanceTargets,
} from '../types/evaluation';

interface PerformanceViewProps {
  activeRun: EvaluationRun | null;
  perfResults: PerformanceBenchmarkProfileResult[];
  onAddPerfResult: (res: PerformanceBenchmarkProfileResult) => void;
  geminiConfigured: boolean | null;
}

const BENCHMARK_PROFILES: Array<{
  id: PerformanceBenchmarkProfileResult['profile'];
  label: string;
  desc: string;
}> = [
  { id: 'load', label: 'Load Test', desc: '25 requests · 5 concurrent' },
  { id: 'stress', label: 'Stress Test', desc: '45 requests · 15 concurrent' },
  { id: 'spike', label: 'Spike Test', desc: '50 requests · 25 burst' },
  { id: 'endurance', label: 'Endurance Test', desc: '60 sustained requests' },
  { id: 'concurrent', label: 'Concurrent Users', desc: '36 requests · 12 users' },
  { id: 'large_document', label: 'Large Document', desc: '12 × 1.2 MB payloads' },
];

export const PerformanceView: React.FC<PerformanceViewProps> = ({
  activeRun,
  perfResults,
  onAddPerfResult,
  geminiConfigured,
}) => {
  const [targets, setTargets] = useState<PerformanceTargets>(
    DEFAULT_PERFORMANCE_TARGETS,
  );
  const [includeLiveGeminiProbe, setIncludeLiveGeminiProbe] = useState(false);
  const [runningProfile, setRunningProfile] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runProfile = async (
    profile: PerformanceBenchmarkProfileResult['profile'],
  ) => {
    setRunningProfile(profile);
    setError(null);
    try {
      const res = await fetch('/api/performance/run-benchmark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile,
          includeLiveGeminiProbe,
          targets,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Benchmark failed');
      } else {
        onAddPerfResult(data as PerformanceBenchmarkProfileResult);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setRunningProfile(null);
    }
  };

  const chartData = perfResults.map((p) => ({
    name: p.profile.replace('_', ' '),
    'Avg (ms)': p.avgLatencyMs,
    'Median (ms)': p.medianLatencyMs,
    'P90 (ms)': p.p90LatencyMs,
    'P95 (ms)': p.p95LatencyMs,
    'Gemini (ms)': p.geminiProcessingMs,
  }));

  return (
    <div className="space-y-6">
      {/* Configurable Performance Targets */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="pb-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">
              Performance, Latency & Cost Efficiency Monitoring
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Execute real concurrent HTTP pipeline benchmarks and optional live Gemini latency probes against configurable SLA thresholds.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeLiveGeminiProbe}
              disabled={geminiConfigured === false}
              onChange={(e) => setIncludeLiveGeminiProbe(e.target.checked)}
              className="rounded border-slate-300 text-slate-900"
            />
            Include Live Gemini Upstream Probe (2 calls/benchmark)
          </label>
        </div>

        <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Target Avg Latency (ms)
            </label>
            <input
              type="number"
              value={targets.maxAvgLatencyMs}
              onChange={(e) =>
                setTargets({ ...targets, maxAvgLatencyMs: Number(e.target.value) || 0 })
              }
              className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Target P95 Latency (ms)
            </label>
            <input
              type="number"
              value={targets.maxP95LatencyMs}
              onChange={(e) =>
                setTargets({ ...targets, maxP95LatencyMs: Number(e.target.value) || 0 })
              }
              className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Max Failure Rate (%)
            </label>
            <input
              type="number"
              step="0.5"
              value={targets.maxFailureRatePct}
              onChange={(e) =>
                setTargets({ ...targets, maxFailureRatePct: Number(e.target.value) || 0 })
              }
              className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Max Cost / Request (USD)
            </label>
            <input
              type="number"
              step="0.001"
              value={targets.maxCostPerRequestUsd}
              onChange={(e) =>
                setTargets({
                  ...targets,
                  maxCostPerRequestUsd: Number(e.target.value) || 0,
                })
              }
              className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
            />
          </div>
        </div>

        {/* Benchmark Profile Triggers */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {BENCHMARK_PROFILES.map((bp) => (
            <div
              key={bp.id}
              className="p-3.5 border border-slate-200 rounded-md flex items-center justify-between gap-3 bg-slate-50/50"
            >
              <div>
                <div className="text-xs font-semibold text-slate-900">{bp.label}</div>
                <div className="text-[11px] text-slate-500 font-mono">{bp.desc}</div>
              </div>
              <button
                type="button"
                disabled={runningProfile !== null}
                onClick={() => runProfile(bp.id)}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Play className="w-3 h-3" />
                {runningProfile === bp.id ? 'Running...' : 'Run'}
              </button>
            </div>
          ))}
        </div>

        {error && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded text-xs text-red-800">
            {error}
          </div>
        )}
      </div>

      {/* Measured Evaluation Run Latency & Cost Summary */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-sm font-semibold text-slate-900">
          Latest Evaluation Suite Latency & Token Economics
        </h2>
        {!activeRun ? (
          <p className="mt-2 text-xs text-slate-500">
            NOT EVALUATED — Execute an evaluation suite to measure end-to-end Gemini processing time, token usage, and cost per successful analysis.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3 text-xs font-mono tabular-nums">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <div className="text-[11px] font-sans text-slate-500">Avg Latency</div>
              <div className="mt-1 font-semibold text-slate-900">
                {activeRun.metrics.avgLatencyMs} ms
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <div className="text-[11px] font-sans text-slate-500">Median (P50)</div>
              <div className="mt-1 font-semibold text-slate-900">
                {activeRun.metrics.medianLatencyMs} ms
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <div className="text-[11px] font-sans text-slate-500">P90 Latency</div>
              <div className="mt-1 font-semibold text-slate-900">
                {activeRun.metrics.p90LatencyMs} ms
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <div className="text-[11px] font-sans text-slate-500">P95 Latency</div>
              <div className="mt-1 font-semibold text-slate-900">
                {activeRun.metrics.p95LatencyMs} ms
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <div className="text-[11px] font-sans text-slate-500">Total Tokens</div>
              <div className="mt-1 font-semibold text-slate-900">
                {activeRun.metrics.totalTokens}
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <div className="text-[11px] font-sans text-slate-500">Total Cost</div>
              <div className="mt-1 font-semibold text-slate-900">
                ${activeRun.metrics.estimatedCostUsd.toFixed(5)}
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <div className="text-[11px] font-sans text-slate-500">Cost / Req</div>
              <div className="mt-1 font-semibold text-slate-900">
                ${activeRun.metrics.costPerRequestUsd.toFixed(5)}
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <div className="text-[11px] font-sans text-slate-500">Cost / Pass</div>
              <div className="mt-1 font-semibold text-slate-900">
                ${activeRun.metrics.costPerSuccessfulAnalysisUsd.toFixed(5)}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Interactive Latency Chart & Benchmark Results Table */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-sm font-semibold text-slate-900">
          Executed Load, Stress & Concurrency Benchmark Results
        </h2>

        {perfResults.length === 0 ? (
          <div className="mt-4 py-10 text-center border border-dashed border-slate-200 rounded-md bg-slate-50 text-xs text-slate-500">
            No load or stress benchmarks executed yet. Select any profile above to run real concurrent HTTP batches and inspect P50/P90/P95 latency.
          </div>
        ) : (
          <div className="mt-4 space-y-6">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Avg (ms)" fill="#0F172A" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="P90 (ms)" fill="#2563EB" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="P95 (ms)" fill="#D97706" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Gemini (ms)" fill="#0D9488" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3">Profile</th>
                    <th className="py-2.5 px-3 text-right">Conc.</th>
                    <th className="py-2.5 px-3 text-right">Req (OK/Fail)</th>
                    <th className="py-2.5 px-3 text-right">Avg</th>
                    <th className="py-2.5 px-3 text-right">Median</th>
                    <th className="py-2.5 px-3 text-right">P90 / P95</th>
                    <th className="py-2.5 px-3 text-right">File Proc</th>
                    <th className="py-2.5 px-3 text-right">Gemini Probe</th>
                    <th className="py-2.5 px-3">SLA Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                  {perfResults.map((p, idx) => (
                    <tr key={`${p.profile}-${idx}`} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-sans font-medium text-slate-900">
                        {p.label}
                      </td>
                      <td className="py-2.5 px-3 text-right">{p.concurrency}</td>
                      <td className="py-2.5 px-3 text-right">
                        {p.totalRequests} ({p.successfulRequests}/{p.failedRequests})
                      </td>
                      <td className="py-2.5 px-3 text-right">{p.avgLatencyMs} ms</td>
                      <td className="py-2.5 px-3 text-right">{p.medianLatencyMs} ms</td>
                      <td className="py-2.5 px-3 text-right">
                        {p.p90LatencyMs} / {p.p95LatencyMs} ms
                      </td>
                      <td className="py-2.5 px-3 text-right">{p.fileProcessingMs} ms</td>
                      <td className="py-2.5 px-3 text-right">
                        {p.geminiProcessingMs > 0 ? `${p.geminiProcessingMs} ms` : 'Skipped'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={
                            p.metTargets
                              ? 'text-emerald-700 font-semibold'
                              : 'text-red-700 font-semibold'
                          }
                        >
                          {p.metTargets ? 'MET TARGET' : 'EXCEEDED'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
