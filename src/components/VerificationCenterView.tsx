import React, { useMemo, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { TrustAndSandboxView } from './TrustAndSandboxView';
import { getTranslation } from '../i18n/translations';
import { AssistantRunRecord, LanguageCode } from '../types/assistant';
import {
  DOMAIN_META,
  DomainId,
  EvaluationRun,
  VerificationStatus,
} from '../types/evaluation';

interface VerificationCenterViewProps {
  globalLanguage: LanguageCode;
  savedAnalyses: AssistantRunRecord[];
  activeRun: EvaluationRun | null;
  geminiConfigured: boolean | null;
  selectedModel: string;
  selectedPromptVersion: string;
}

export const VerificationCenterView: React.FC<VerificationCenterViewProps> = ({
  globalLanguage,
  savedAnalyses,
  activeRun,
  geminiConfigured,
  selectedModel,
  selectedPromptVersion,
}) => {
  const t = getTranslation(globalLanguage);
  const [statusFilter, setStatusFilter] = useState<'ALL' | VerificationStatus>('ALL');
  const [domainFilter, setDomainFilter] = useState<'ALL' | DomainId>('ALL');

  const historyItems = useMemo(() => {
    const items: Array<{
      id: string;
      sourceType: 'Assistant Analysis' | 'Evaluation Case';
      title: string;
      domain: DomainId;
      status: VerificationStatus;
      notice: string;
      confidence: string;
      conflictingClaims: string[];
      timestamp: string;
    }> = [];

    for (const a of savedAnalyses) {
      items.push({
        id: a.id,
        sourceType: 'Assistant Analysis',
        title: a.title,
        domain: a.domain,
        status: a.result.evidenceAndReferences.verificationStatus,
        notice:
          a.result.evidenceAndReferences.verificationNotice ||
          t.common.notIndependentlyVerified,
        confidence: a.result.confidenceAndLimitations.confidenceLevel,
        conflictingClaims: a.result.evidenceAndReferences.conflictingClaims,
        timestamp: a.createdAt,
      });
    }

    if (activeRun) {
      for (const r of activeRun.results) {
        items.push({
          id: `${activeRun.id}-${r.testCaseId}`,
          sourceType: 'Evaluation Case',
          title: `${r.testCaseId}: ${r.title}`,
          domain: r.domain,
          status: r.verificationStatus,
          notice:
            r.verificationStatus === 'VERIFIED_SOURCE'
              ? 'Matched benchmark reference fixture'
              : t.common.notIndependentlyVerified,
          confidence: r.status,
          conflictingClaims: [],
          timestamp: activeRun.completedAt,
        });
      }
    }

    return items.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (domainFilter !== 'ALL' && item.domain !== domainFilter) return false;
      return true;
    });
  }, [savedAnalyses, activeRun, statusFilter, domainFilter, t.common.notIndependentlyVerified]);

  return (
    <div className="space-y-6">
      {/* Live Sandbox & 5-Tier Verification Matrix */}
      <TrustAndSandboxView
        activeRun={activeRun}
        geminiConfigured={geminiConfigured}
        selectedModel={selectedModel}
        selectedPromptVersion={selectedPromptVersion}
      />

      {/* Verification History Log */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Verification History & Claim Conflict Registry
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Outputs without external authoritative corroboration explicitly display "{t.common.notIndependentlyVerified}".
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Filter verification status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | VerificationStatus)}
              className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">All Verification Tiers</option>
              <option value="VERIFIED_SOURCE">VERIFIED SOURCE</option>
              <option value="PARTIALLY_SUPPORTED">PARTIALLY SUPPORTED</option>
              <option value="UNVERIFIED">UNVERIFIED</option>
              <option value="CONFLICTING_INFORMATION">CONFLICTING INFORMATION</option>
              <option value="SOURCE_UNAVAILABLE">SOURCE UNAVAILABLE</option>
            </select>
            <select
              aria-label="Filter verification domain"
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value as 'ALL' | DomainId)}
              className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">All 7 Domains</option>
              {(Object.keys(DOMAIN_META) as DomainId[]).map((d) => (
                <option key={d} value={d}>
                  {DOMAIN_META[d].shortLabel}
                </option>
              ))}
            </select>
          </div>
        </div>

        {historyItems.length === 0 ? (
          <div className="mt-4 py-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded text-xs text-slate-500 dark:text-slate-400">
            No verification records match the current filters. Run an analysis in the Universal AI Assistant or Evaluation Lab.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-3">Source</th>
                  <th className="py-2.5 px-3">Title</th>
                  <th className="py-2.5 px-3">Domain</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Verification Notice</th>
                  <th className="py-2.5 px-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {historyItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {item.sourceType}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                      {item.title}
                      {item.conflictingClaims.length > 0 && (
                        <div className="text-[11px] text-red-700 dark:text-red-400 mt-0.5">
                          Conflict: {item.conflictingClaims.join('; ')}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                      {DOMAIN_META[item.domain].shortLabel}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      {item.status}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 max-w-md">
                      {item.notice}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(item.timestamp).toLocaleString()}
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
