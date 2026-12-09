import React, { useEffect, useId, useState } from 'react';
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
import { Play, RefreshCw } from 'lucide-react';
import { TelemetrySummary } from './PlatformOverviewView';
import { runPerformanceBenchmark } from '../lib/apiClient';
import {
  DEFAULT_PERFORMANCE_TARGETS,
  EvaluationRun,
  PerformanceBenchmarkProfileResult,
  PerformanceTargets,
} from '../types/evaluation';

interface PerformanceViewProps {
  activeRun: EvaluationRun | null;
  perfResults: PerformanceBenchmarkProfileResult[];
  telemetry: TelemetrySummary | null;
  onRefreshTelemetry: () => Promise<void>;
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
  telemetry,
  onRefreshTelemetry,
  onAddPerfResult,
  geminiConfigured,
}) => {
  const probeCheckboxId = useId();
  const avgLatencyId = useId();
  const p95LatencyId = useId();
  const maxFailureId = useId();
  const maxCostId = useId();

  const [targets, setTargets] = useState<PerformanceTargets>(
    DEFAULT_PERFORMANCE_TARGETS,
  );
  const [includeLiveGeminiProbe, setIncludeLiveGeminiProbe] = useState(false);
  const [runningProfile, setRunningProfile] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onRefreshTelemetry().catch(() => {});
  }, [onRefreshTelemetry]);

  const runProfile = async (
    profile: PerformanceBenchmarkProfileResult['profile'],
  ) => {
    setRunningProfile(profile);
    setError(null);
    try {
      const data = await runPerformanceBenchmark({
        profile,
        includeLiveGeminiProbe,
        targets,
      });
      onAddPerfResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Benchmark failed');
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
      {/* Live Backend API Telemetry */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Performance Monitor & Live API Telemetry
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tracks real backend API volume, success/failure rates, latency percentiles, Gemini processing duration, token volume, and concurrent benchmarks.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRefreshTelemetry()}
            className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Telemetry
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs font-mono tabular-nums">
          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
            <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">API Requests</div>
            <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
              {telemetry ? telemetry.totalRequests : 0}
            </div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
            <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">Success Rate</div>
            <div className="mt-1 font-semibold text-emerald-700 dark:text-emerald-400">
              {telemetry && telemetry.totalRequests > 0 ? `${telemetry.successRatePct}%` : '—'}
            </div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
            <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">Error Rate</div>
            <div className="mt-1 font-semibold text-red-700 dark:text-red-400">
              {telemetry && telemetry.totalRequests > 0 ? `${telemetry.errorRatePct}%` : '—'}
            </div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
            <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">Avg Latency</div>
            <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
              {telemetry && telemetry.totalRequests > 0 ? `${telemetry.avgLatencyMs} ms` : '—'}
            </div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
            <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">P90 / P95</div>
            <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
              {telemetry && telemetry.totalRequests > 0
                ? `${telemetry.p90LatencyMs}/${telemetry.p95LatencyMs} ms`
                : '—'}
            </div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
            <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">Tokens Logged</div>
            <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
              {telemetry ? telemetry.totalTokens : 0}
            </div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
            <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">Est. Cost</div>
            <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
              ${telemetry ? telemetry.estimatedCostUsd.toFixed(5) : '0.00000'}
            </div>
          </div>
        </div>

        {telemetry && telemetry.recentEntries.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-2 px-3">Endpoint</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-right">Total Latency</th>
                  <th className="py-2 px-3 text-right">Gemini Latency</th>
                  <th className="py-2 px-3 text-right">Tokens</th>
                  <th className="py-2 px-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                {telemetry.recentEntries.slice(0, 8).map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2 px-3 text-slate-800 dark:text-slate-200">
                      {entry.method} {entry.endpoint}
                    </td>
                    <td
                      className={`py-2 px-3 font-semibold ${
                        entry.success
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      HTTP {entry.statusCode}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-700 dark:text-slate-300">
                      {entry.latencyMs} ms
                    </td>
                    <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-400">
                      {entry.geminiLatencyMs ? `${entry.geminiLatencyMs} ms` : '—'}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-400">
                      {entry.tokensUsed ?? 0}
                    </td>
                    <td className="py-2 px-3 text-[11px] text-slate-500 dark:text-slate-400">
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Configurable Performance Targets */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Concurrent Load, Stress & Spike Benchmarks
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Execute real concurrent HTTP pipeline benchmarks and optional live Gemini latency probes against configurable SLA thresholds.
            </p>
          </div>
          <label
            htmlFor={probeCheckboxId}
            className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <input
              id={probeCheckboxId}
              type="checkbox"
              checked={includeLiveGeminiProbe}
              disabled={geminiConfigured === false}
              onChange={(e) => setIncludeLiveGeminiProbe(e.target.checked)}
              className="rounded border-slate-300 text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
            Include Live Gemini Upstream Probe (2 calls/benchmark)
          </label>
        </div>

        <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor={avgLatencyId}
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Target Avg Latency (ms)
            </label>
            <input
              id={avgLatencyId}
              type="number"
              value={targets.maxAvgLatencyMs}
              onChange={(e) =>
                setTargets({ ...targets, maxAvgLatencyMs: Number(e.target.value) || 0 })
              }
              className="w-full px-3 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
          </div>
          <div>
            <label
              htmlFor={p95LatencyId}
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Target P95 Latency (ms)
            </label>
            <input
              id={p95LatencyId}
              type="number"
              value={targets.maxP95LatencyMs}
              onChange={(e) =>
                setTargets({ ...targets, maxP95LatencyMs: Number(e.target.value) || 0 })
              }
              className="w-full px-3 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
          </div>
          <div>
            <label
              htmlFor={maxFailureId}
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Max Failure Rate (%)
            </label>
            <input
              id={maxFailureId}
              type="number"
              step="0.5"
              value={targets.maxFailureRatePct}
              onChange={(e) =>
                setTargets({ ...targets, maxFailureRatePct: Number(e.target.value) || 0 })
              }
              className="w-full px-3 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
          </div>
          <div>
            <label
              htmlFor={maxCostId}
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Max Cost / Request (USD)
            </label>
            <input
              id={maxCostId}
              type="number"
              step="0.001"
              value={targets.maxCostPerRequestUsd}
              onChange={(e) =>
                setTargets({
                  ...targets,
                  maxCostPerRequestUsd: Number(e.target.value) || 0,
                })
              }
              className="w-full px-3 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
          </div>
        </div>

        {/* Benchmark Profile Triggers */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {BENCHMARK_PROFILES.map((bp) => (
            <div
              key={bp.id}
              className="p-3.5 border border-slate-200 dark:border-slate-800 rounded-md flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-950/50"
            >
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {bp.label}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  {bp.desc}
                </div>
              </div>
              <button
                type="button"
                disabled={runningProfile !== null}
                onClick={() => runProfile(bp.id)}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white rounded hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Play className="w-3 h-3" aria-hidden="true" />
                {runningProfile === bp.id ? 'Running...' : 'Run'}
              </button>
            </div>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded text-xs text-red-800 dark:text-red-200"
          >
            {error}
          </div>
        )}
      </div>

      {/* Measured Evaluation Run Latency & Cost Summary */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Latest Evaluation Suite Latency & Token Economics
        </h2>
        {!activeRun ? (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            NOT EVALUATED — Execute an evaluation suite in Evaluation Lab to measure end-to-end Gemini processing time, token usage, and cost per successful analysis.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3 text-xs font-mono tabular-nums">
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
              <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">Avg Latency</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                {activeRun.metrics.avgLatencyMs} ms
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
              <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">Median (P50)</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                {activeRun.metrics.medianLatencyMs} ms
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
              <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">P90 Latency</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                {activeRun.metrics.p90LatencyMs} ms
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
              <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">P95 Latency</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                {activeRun.metrics.p95LatencyMs} ms
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
              <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">Total Tokens</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                {activeRun.metrics.totalTokens}
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
              <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">Total Cost</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                ${activeRun.metrics.estimatedCostUsd.toFixed(5)}
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
              <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">Cost / Req</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                ${activeRun.metrics.costPerRequestUsd.toFixed(5)}
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
              <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">Cost / Pass</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                ${activeRun.metrics.costPerSuccessfulAnalysisUsd.toFixed(5)}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Interactive Latency Chart & Benchmark Results Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Executed Load, Stress & Concurrency Benchmark Results
        </h2>

        {perfResults.length === 0 ? (
          <div className="mt-4 py-10 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-md bg-slate-50 dark:bg-slate-950 text-xs text-slate-500 dark:text-slate-400">
            No load or stress benchmarks executed yet. Select any profile above to run real concurrent HTTP batches and inspect P50/P90/P95 latency.
          </div>
        ) : (
          <div className="mt-4 space-y-6">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#64748B33" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94A3B8' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#94A3B8' }} />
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
                  <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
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
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                  {perfResults.map((p, idx) => (
                    <tr key={`${p.profile}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3 font-sans font-medium text-slate-900 dark:text-slate-100">
                        {p.label}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                        {p.concurrency}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                        {p.totalRequests} ({p.successfulRequests}/{p.failedRequests})
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                        {p.avgLatencyMs} ms
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                        {p.medianLatencyMs} ms
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                        {p.p90LatencyMs} / {p.p95LatencyMs} ms
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                        {p.fileProcessingMs} ms
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                        {p.geminiProcessingMs > 0 ? `${p.geminiProcessingMs} ms` : 'Skipped'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={
                            p.metTargets
                              ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                              : 'text-red-700 dark:text-red-400 font-semibold'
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
