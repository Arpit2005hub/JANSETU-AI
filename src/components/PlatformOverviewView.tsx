import React, { useId, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  FileText,
  Globe2,
  HeartPulse,
  Languages,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sprout,
  Siren,
  Car,
  Landmark,
  Newspaper,
  GraduationCap,
} from 'lucide-react';
import { getTranslation } from '../i18n/translations';
import {
  ApiTelemetryEntry,
  AssistantRunRecord,
  LanguageCode,
  PageId,
} from '../types/assistant';
import { DOMAIN_META, DomainId, EvaluationRun } from '../types/evaluation';

export interface TelemetrySummary {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  successRatePct: number;
  errorRatePct: number;
  avgLatencyMs: number;
  p90LatencyMs: number;
  p95LatencyMs: number;
  totalTokens: number;
  estimatedCostUsd: number;
  recentEntries: ApiTelemetryEntry[];
}

interface PlatformOverviewViewProps {
  language: LanguageCode;
  geminiConfigured: boolean | null;
  savedAnalyses: AssistantRunRecord[];
  runs: EvaluationRun[];
  telemetry: TelemetrySummary | null;
  recentActivity: Array<{ id: string; label: string; time: string; domain?: string }>;
  onNavigate: (page: PageId) => void;
  onQuickLaunchAssistant: (text: string, domainMode: 'auto' | DomainId) => void;
  onSelectReport: (record: AssistantRunRecord) => void;
}

const DOMAIN_CARDS: Array<{
  id: DomainId;
  page: PageId;
  icon: typeof HeartPulse;
  accent: string;
  desc: string;
}> = [
  {
    id: 'healthcare',
    page: 'healthcare',
    icon: HeartPulse,
    accent: 'text-rose-600 dark:text-rose-400',
    desc: 'Medical record summaries, timelines, terminology helper, and appointment preparation.',
  },
  {
    id: 'agriculture',
    page: 'agriculture',
    icon: Sprout,
    accent: 'text-emerald-600 dark:text-emerald-400',
    desc: 'Crop symptom image analysis, weather context, risk indicators, and KVK checklists.',
  },
  {
    id: 'education',
    page: 'education',
    icon: GraduationCap,
    accent: 'text-indigo-600 dark:text-indigo-400',
    desc: 'Syllabus breakdown, multilingual study explanations, and structured study schedules.',
  },
  {
    id: 'emergency',
    page: 'emergency',
    icon: Siren,
    accent: 'text-red-600 dark:text-red-400',
    desc: 'Urgency triage, incident intake, missing GPS alerts, and emergency helplines (112/108).',
  },
  {
    id: 'traffic',
    page: 'traffic',
    icon: Car,
    accent: 'text-amber-600 dark:text-amber-400',
    desc: 'Corridor hazard extraction, waterlogging precautions, and citizen report formatting.',
  },
  {
    id: 'civic',
    page: 'civic',
    icon: Landmark,
    accent: 'text-blue-600 dark:text-blue-400',
    desc: 'Government schemes, department routing, eligibility checks, and document checklists.',
  },
  {
    id: 'news',
    page: 'news',
    icon: Newspaper,
    accent: 'text-teal-600 dark:text-teal-400',
    desc: 'Circular verification, multi-source claim comparison, and misinformation alerts.',
  },
];

export const PlatformOverviewView: React.FC<PlatformOverviewViewProps> = ({
  language,
  geminiConfigured,
  savedAnalyses,
  runs,
  telemetry,
  recentActivity,
  onNavigate,
  onQuickLaunchAssistant,
  onSelectReport,
}) => {
  const t = getTranslation(language);
  const quickInputId = useId();
  const [quickInput, setQuickInput] = useState('');
  const [quickDomain, setQuickDomain] = useState<'auto' | DomainId>('auto');

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim()) return;
    onQuickLaunchAssistant(quickInput.trim(), quickDomain);
  };

  const approvedCount = savedAnalyses.filter((a) => a.userApprovedAction).length;
  const unverifiedCount = savedAnalyses.filter(
    (a) =>
      a.result.evidenceAndReferences.verificationStatus === 'UNVERIFIED' ||
      a.result.evidenceAndReferences.verificationStatus === 'PARTIALLY_SUPPORTED',
  ).length;
  const latestRun = runs[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Hero Command Strip + Universal AI Input Launcher */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-xs font-mono font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              JANSETU AI · {t.tagline}
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Universal Multilingual Multimodal Societal Intelligence
            </h1>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 max-w-3xl">
              Convert unstructured text, voice, images, and PDFs across 16 languages into structured insights, evidence-aware checks, and human-approved actions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('multilingual')}
              className="px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Languages className="w-3.5 h-3.5" aria-hidden="true" />
              {t.nav.multilingual}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('evaluation')}
              className="px-3 py-2 text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              {t.nav.evaluation}
            </button>
          </div>
        </div>

        {/* AI Integration Pending Notice */}
        {geminiConfigured === false && (
          <div className="mt-4 p-3.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <span className="font-semibold font-mono">STATUS: AI Integration Pending (Demo Mode Active)</span>
              <span className="mx-1.5">·</span>
              <span>
                All 7 domain pages, 16-language localization, and Assistant workflows run locally using clearly labelled sample demonstration outputs. Live Gemini AI integration can be enabled later by adding <code className="font-mono">GEMINI_API_KEY</code> on the backend.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="px-2.5 py-1 text-[11px] font-medium border border-amber-300 dark:border-amber-700 rounded bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              Configuration Guide
            </button>
          </div>
        )}

        {/* Universal AI Quick Launcher */}
        <form onSubmit={handleQuickSubmit} className="mt-5">
          <label
            htmlFor={quickInputId}
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2"
          >
            {t.nav.assistant} — Quick Universal Input (Auto-detects Language & Domain)
          </label>
          <div className="flex flex-col md:flex-row gap-2.5">
            <select
              aria-label={t.common.domainRouting}
              value={quickDomain}
              onChange={(e) => setQuickDomain(e.target.value as 'auto' | DomainId)}
              className="px-3 py-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 md:w-52 shrink-0"
            >
              <option value="auto">Auto Domain Routing</option>
              {(Object.keys(DOMAIN_META) as DomainId[]).map((d) => (
                <option key={d} value={d}>
                  {DOMAIN_META[d].label}
                </option>
              ))}
            </select>
            <input
              id={quickInputId}
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="Ask in English, Hindi, Hinglish, Urdu, Tamil, Bengali, Spanish... or paste a circular / report"
              className="flex-1 px-3.5 py-2.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              className="px-4 py-2.5 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-md hover:bg-slate-800 dark:hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              {t.common.analyze}
            </button>
          </div>
        </form>
      </div>

      {/* Platform Usage, Verification & System Health KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <div className="text-xs text-slate-500 dark:text-slate-400">Saved Analyses</div>
          <div className="mt-1 text-2xl font-semibold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            {savedAnalyses.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {approvedCount} user-approved
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <div className="text-xs text-slate-500 dark:text-slate-400">Supported Languages</div>
          <div className="mt-1 text-2xl font-semibold font-mono text-blue-700 dark:text-blue-400 tabular-nums">
            16
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Incl. Hinglish & Urdu RTL
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <div className="text-xs text-slate-500 dark:text-slate-400">API Telemetry Calls</div>
          <div className="mt-1 text-2xl font-semibold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            {telemetry ? telemetry.totalRequests : 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {telemetry && telemetry.totalRequests > 0
              ? `${telemetry.successRatePct}% success`
              : 'Measured live'}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <div className="text-xs text-slate-500 dark:text-slate-400">Verification Checks</div>
          <div className="mt-1 text-2xl font-semibold font-mono text-amber-700 dark:text-amber-400 tabular-nums">
            {unverifiedCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Unverified / partial flagged
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <div className="text-xs text-slate-500 dark:text-slate-400">Evaluation Lab</div>
          <div className="mt-1 text-xl font-semibold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
            {latestRun ? `${latestRun.metrics.intentAccuracy}%` : 'NOT RUN'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {latestRun ? `${runs.length} run(s) stored` : 'Run in Eval Lab'}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <div className="text-xs text-slate-500 dark:text-slate-400">AI Configuration Status</div>
          <div className="mt-1 text-sm font-semibold font-mono flex items-center gap-1.5 text-slate-900 dark:text-slate-100">
            {geminiConfigured ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>AI Integration Active</span>
              </>
            ) : (
              <>
                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>AI Integration Pending</span>
              </>
            )}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {geminiConfigured ? 'Live Gemini Server Key' : 'Demo Mode Samples · Ready'}
          </div>
        </div>
      </div>

      {/* 7 Dedicated Domain Workspaces Grid */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              7 Dedicated Intelligence Workspaces
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Domain-calibrated workflows with mandatory safety notices, structured extraction, and user approval gates.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {DOMAIN_CARDS.map((card) => {
            const Icon = card.icon;
            const domainCount = savedAnalyses.filter((a) => a.domain === card.id).length;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onNavigate(card.page)}
                className="text-left p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2">
                      <Icon className={`w-4 h-4 ${card.accent}`} />
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {t.nav[card.page]}
                      </span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {card.desc}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  <span>Open Workspace</span>
                  <span>{domainCount} saved</span>
                </div>
              </button>
            );
          })}

          {/* Quick Action Card: Verification & Reports */}
          <button
            type="button"
            onClick={() => onNavigate('verification')}
            className="text-left p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2">
                  <Globe2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.nav.verification}
                  </span>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Audit source reliability, conflicting circulars, publication dates, and unverified warnings.
              </p>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <span>Inspect Evidence</span>
              <span>5 Tiers</span>
            </div>
          </button>
        </div>
      </div>

      {/* Bottom Grid: Recent Analyses & Reports + Recent Activity & Quick Shortcuts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recent Analyses & Saved Reports
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
            >
              View All Reports
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {savedAnalyses.length === 0 ? (
            <div className="mt-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-md">
              No saved analyses yet. Run a query in Universal AI Assistant or any Domain Workspace to generate structured reports.
            </div>
          ) : (
            <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
              {savedAnalyses.slice(0, 5).map((rec) => (
                <div
                  key={rec.id}
                  className="py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {rec.title}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                      <span>{rec.domain}</span>
                      <span>·</span>
                      <span>{rec.inputLanguage} → {rec.outputLanguage}</span>
                      <span>·</span>
                      <span>{rec.result.evidenceAndReferences.verificationStatus}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectReport(rec)}
                    className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                  >
                    Open
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent Platform Activity & Quick Shortcuts
              </h2>
            </div>

            {recentActivity.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                Session activity will appear here as you run AI workflows, translations, benchmarks, or evaluations.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5 text-xs">
                {recentActivity.slice(0, 6).map((act) => (
                  <li
                    key={act.id}
                    className="flex items-start justify-between gap-3 text-slate-700 dark:text-slate-300"
                  >
                    <span className="truncate">{act.label}</span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                      {act.time}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('performance')}
              className="px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 text-left flex items-center gap-2 text-slate-700 dark:text-slate-200"
            >
              <Activity className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">{t.nav.performance}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 text-left flex items-center gap-2 text-slate-700 dark:text-slate-200"
            >
              <FileText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="truncate">{t.nav.reports}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
