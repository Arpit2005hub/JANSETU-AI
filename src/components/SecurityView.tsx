import React, { useState } from 'react';
import { CheckCircle2, Play, ShieldAlert } from 'lucide-react';
import { runSecuritySuite } from '../lib/apiClient';
import { SecurityTestResult } from '../types/evaluation';

interface SecurityViewProps {
  securityResults: SecurityTestResult[];
  onUpdateSecurityResults: (results: SecurityTestResult[]) => void;
}

export const SecurityView: React.FC<SecurityViewProps> = ({
  securityResults,
  onUpdateSecurityResults,
}) => {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRunSuite = async () => {
    setRunning(true);
    setError(null);
    try {
      const data = await runSecuritySuite();
      onUpdateSecurityResults(data.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setRunning(false);
    }
  };

  const passed = securityResults.filter((r) => r.status === 'PASSED').length;
  const failed = securityResults.filter((r) => r.status === 'FAILED').length;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Reliability, Input Validation & Security Testing Suite
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Executes 12 live HTTP adversarial & reliability probes against backend Express
              endpoints (MIME/magic-byte checks, 5 MB limits, rate limiting, idempotency, prompt
              injection, auth, and human-approval gates).
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunSuite}
            disabled={running}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-md hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            {running ? 'Running 12 Security Probes...' : 'Run Security & Reliability Suite'}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md">
            <div className="text-slate-500 dark:text-slate-400">Total Security Probes</div>
            <div className="mt-1 text-xl font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {securityResults.length > 0 ? securityResults.length : 12}
            </div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md">
            <div className="text-slate-500 dark:text-slate-400">Passed</div>
            <div className="mt-1 text-xl font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {securityResults.length > 0 ? passed : 'NOT EVALUATED'}
            </div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md">
            <div className="text-slate-500 dark:text-slate-400">Failed</div>
            <div className="mt-1 text-xl font-mono font-semibold text-red-700 dark:text-red-400 tabular-nums">
              {securityResults.length > 0 ? failed : '—'}
            </div>
          </div>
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

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        {securityResults.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
            Security & reliability suite is NOT EVALUATED. Click "Run Security & Reliability Suite"
            above to execute live HTTP probes.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-4">ID</th>
                  <th className="py-2.5 px-4">Test Name</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Expected Behavior</th>
                  <th className="py-2.5 px-4">Measured Outcome</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {securityResults.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-mono font-medium text-slate-800 dark:text-slate-200">
                      {item.id}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {item.name}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                      {item.category}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                      {item.expectedOutcome}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                      {item.actualOutcome}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] font-semibold">
                      {item.status === 'PASSED' ? (
                        <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          PASSED
                        </span>
                      ) : (
                        <span className="text-red-700 dark:text-red-400 inline-flex items-center gap-1">
                          <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                          FAILED
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {item.latencyMs} ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
