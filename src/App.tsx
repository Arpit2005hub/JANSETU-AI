import { useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  Activity,
  Database,
  LayoutDashboard,
  Layers,
  LogIn,
  LogOut,
  Menu,
  Play,
  ShieldCheck,
  ShieldAlert,
  X,
} from 'lucide-react';
import { DatasetsAndHistoryView } from './components/DatasetsAndHistoryView';
import { DomainsAndModalitiesView } from './components/DomainsAndModalitiesView';
import { OverviewView } from './components/OverviewView';
import { PerformanceView } from './components/PerformanceView';
import { SecurityView } from './components/SecurityView';
import { TrustAndSandboxView } from './components/TrustAndSandboxView';
import { BENCHMARK_TEST_CASES } from './data/benchmarkDatasets';
import {
  auth,
  googleAuthProvider,
  testFirestoreConnection,
} from './lib/firebase';
import {
  loadCustomDatasetCasesFromFirestore,
  loadTestRunsFromFirestore,
  saveCustomDatasetCaseToFirestore,
  saveTestRunToFirestore,
  syncUserProfile,
} from './lib/firestoreStore';
import { buildEvaluationMarkdownReport } from './lib/reportGenerator';
import {
  DEFAULT_ACCURACY_TARGETS,
  DomainId,
  EvaluationRun,
  ModalityId,
  PerformanceBenchmarkProfileResult,
  RunType,
  SecurityTestResult,
  TestCase,
} from './types/evaluation';

type TabId =
  | 'overview'
  | 'domains'
  | 'trust'
  | 'performance'
  | 'security'
  | 'datasets';

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'domains', label: 'Domains & Modalities', icon: Layers },
  { id: 'trust', label: 'Trust & Verification', icon: ShieldCheck },
  { id: 'performance', label: 'Performance & Cost', icon: Activity },
  { id: 'security', label: 'Security & Reliability', icon: ShieldAlert },
  { id: 'datasets', label: 'Datasets & History', icon: Database },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Backend capability state
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [selectedModel, setSelectedModel] = useState('gemini-4-hydrogen');
  const [selectedPromptVersion, setSelectedPromptVersion] = useState('v1.1-high-recall');

  // Firebase auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Evaluation state (no fabricated runs on initial load!)
  const [catalogCases, setCatalogCases] = useState<TestCase[]>(BENCHMARK_TEST_CASES);
  const [runs, setRuns] = useState<EvaluationRun[]>([]);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [securityResults, setSecurityResults] = useState<SecurityTestResult[]>([]);
  const [perfResults, setPerfResults] = useState<PerformanceBenchmarkProfileResult[]>([]);

  const [isRunningEval, setIsRunningEval] = useState(false);
  const [evalBannerError, setEvalBannerError] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Check backend health & Firestore connectivity on boot
  useEffect(() => {
    testFirestoreConnection().catch(() => {});

    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        setGeminiConfigured(Boolean(data.geminiConfigured));
      })
      .catch(() => {
        setGeminiConfigured(false);
      });
  }, []);

  // Auth listener & Firestore data sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser && nextUser.emailVerified) {
        try {
          await syncUserProfile();
          const [storedCases, storedRuns] = await Promise.all([
            loadCustomDatasetCasesFromFirestore(),
            loadTestRunsFromFirestore(BENCHMARK_TEST_CASES),
          ]);
          if (storedCases.length > 0) {
            setCatalogCases((prev) => {
              const ids = new Set(prev.map((c) => c.id));
              return [...prev, ...storedCases.filter((c) => !ids.has(c.id))];
            });
          }
          if (storedRuns.length > 0) {
            setRuns((prev) => {
              const ids = new Set(prev.map((r) => r.id));
              const merged = [...prev, ...storedRuns.filter((r) => !ids.has(r.id))];
              merged.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
              return merged;
            });
            setActiveRunId((curr) => curr ?? storedRuns[0].id);
          }
        } catch (err) {
          setSyncNotice(
            err instanceof Error ? err.message : 'Unable to load saved runs from Firestore.',
          );
        }
      }
    });
    return unsub;
  }, []);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const activeRun = runs.find((r) => r.id === activeRunId) ?? runs[0] ?? null;

  const executeEvaluation = async (params: {
    suiteName: string;
    runType: RunType;
    domain?: DomainId;
    modality?: ModalityId;
  }) => {
    setIsRunningEval(true);
    setEvalBannerError(null);
    setSyncNotice(null);

    try {
      const customCasesToInclude = catalogCases.filter((c) => {
        if (params.domain && c.domain !== params.domain) return false;
        if (params.modality && c.modality !== params.modality) return false;
        return true;
      });

      const res = await fetch('/api/evaluate/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          suiteName: params.suiteName,
          runType: params.runType,
          domain: params.domain,
          modality: params.modality,
          model: selectedModel,
          promptVersion: selectedPromptVersion,
          customCases: customCasesToInclude,
          targets: DEFAULT_ACCURACY_TARGETS,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEvalBannerError(data.error || `Evaluation failed (HTTP ${res.status})`);
        return;
      }

      const run = data as EvaluationRun;
      setRuns((prev) => [run, ...prev]);
      setActiveRunId(run.id);

      if (user && user.emailVerified) {
        try {
          await saveTestRunToFirestore(run);
          setSyncNotice(`Run ${run.id.slice(0, 12)} persisted to Firestore.`);
        } catch (err) {
          setSyncNotice(
            err instanceof Error ? err.message : 'Run completed locally; Firestore save failed.',
          );
        }
      }
    } catch (err) {
      setEvalBannerError(err instanceof Error ? err.message : 'Network error during evaluation');
    } finally {
      setIsRunningEval(false);
    }
  };

  const handleAddCustomCase = async (tc: TestCase) => {
    setCatalogCases((prev) => [tc, ...prev]);
    if (user && user.emailVerified) {
      await saveCustomDatasetCaseToFirestore({
        datasetId: 'custom_suite_v1',
        datasetName: 'Evaluator Custom Ground-Truth Suite',
        version: 'custom-v1',
        provenance: tc.provenance,
        testCase: tc,
      });
      setSyncNotice(`Test case ${tc.id} saved to Firestore.`);
    }
  };

  const handleExportReport = () => {
    const md = buildEvaluationMarkdownReport({
      run: activeRun,
      securityResults,
      perfResults,
      datasetCount: catalogCases.length,
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jansetu-evaluation-report-${activeRun?.id ?? 'not-evaluated'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const currentSectionTitle =
    NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-white border-r border-slate-200 shrink-0">
        <div className="h-14 px-5 flex items-center border-b border-slate-200">
          <span className="text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap">
            JANSETU AI
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full px-3 py-2 text-xs font-medium rounded-md flex items-center gap-2.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Model & Prompt Configuration for Regression Testing */}
        <div className="p-4 border-t border-slate-200 space-y-3 text-xs">
          <div className="font-semibold text-slate-800">
            Evaluation Configuration
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              Target Model
            </label>
            <select
              aria-label="Target Gemini model"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded text-slate-800"
            >
              <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
              <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              Prompt Version
            </label>
            <select
              aria-label="Prompt version"
              value={selectedPromptVersion}
              onChange={(e) => setSelectedPromptVersion(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded text-slate-800"
            >
              <option value="v1.1-high-recall">v1.1-high-recall</option>
              <option value="v1.0-strict">v1.0-strict</option>
            </select>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-white h-full border-r border-slate-200 flex flex-col z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="text-sm font-bold text-slate-900">JANSETU AI</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-1 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-xs font-medium rounded-md flex items-center gap-2.5 ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-slate-500 truncate">
              <span>JANSETU AI</span>
              <span className="mx-1.5">/</span>
              <span>Evaluation Framework</span>
              <span className="mx-1.5">/</span>
              <span className="font-medium text-slate-900">{currentSectionTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {authReady && (
              user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline max-w-[140px] truncate">
                    {user.email}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In to Save</span>
                </button>
              )
            )}
            <button
              type="button"
              onClick={() =>
                executeEvaluation({
                  suiteName: 'Full 7-Domain & Multimodal Suite',
                  runType: 'ALL',
                })
              }
              disabled={isRunningEval || geminiConfigured === false}
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              {isRunningEval ? 'Running...' : 'Run All Suites'}
            </button>
          </div>
        </header>

        {/* Feedback / Error Notices */}
        {(evalBannerError || authError || syncNotice) && (
          <div className="px-4 lg:px-6 pt-4 space-y-2">
            {evalBannerError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                {evalBannerError}
              </div>
            )}
            {authError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                {authError}
              </div>
            )}
            {syncNotice && (
              <div className="p-3 bg-slate-100 border border-slate-200 rounded-md text-xs text-slate-700 flex items-center justify-between">
                <span>{syncNotice}</span>
                <button
                  type="button"
                  onClick={() => setSyncNotice(null)}
                  className="text-slate-500 hover:text-slate-900 ml-3"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>
        )}

        {/* Active View Viewport */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              activeRun={activeRun}
              targets={DEFAULT_ACCURACY_TARGETS}
              isRunning={isRunningEval}
              geminiConfigured={geminiConfigured}
              totalCatalogCases={catalogCases.length}
              onRunAllSuites={() =>
                executeEvaluation({
                  suiteName: 'Full 7-Domain & Multimodal Suite',
                  runType: 'ALL',
                })
              }
              onExportReport={handleExportReport}
              onNavigate={(tab) => setActiveTab(tab as TabId)}
            />
          )}

          {activeTab === 'domains' && (
            <DomainsAndModalitiesView
              activeRun={activeRun}
              isRunning={isRunningEval}
              geminiConfigured={geminiConfigured}
              onRunDomain={(domain) =>
                executeEvaluation({
                  suiteName: `Domain Suite: ${domain}`,
                  runType: 'DOMAIN',
                  domain,
                })
              }
              onRunModality={(modality) =>
                executeEvaluation({
                  suiteName: `Modality Suite: ${modality}`,
                  runType: 'MULTIMODAL',
                  modality,
                })
              }
            />
          )}

          {activeTab === 'trust' && (
            <TrustAndSandboxView
              activeRun={activeRun}
              geminiConfigured={geminiConfigured}
              selectedModel={selectedModel}
              selectedPromptVersion={selectedPromptVersion}
            />
          )}

          {activeTab === 'performance' && (
            <PerformanceView
              activeRun={activeRun}
              perfResults={perfResults}
              onAddPerfResult={(res) => setPerfResults((prev) => [res, ...prev])}
              geminiConfigured={geminiConfigured}
            />
          )}

          {activeTab === 'security' && (
            <SecurityView
              securityResults={securityResults}
              onUpdateSecurityResults={setSecurityResults}
            />
          )}

          {activeTab === 'datasets' && (
            <DatasetsAndHistoryView
              cases={catalogCases}
              runs={runs}
              activeRunId={activeRun?.id ?? null}
              isAuthenticated={Boolean(user && user.emailVerified)}
              onSelectRun={setActiveRunId}
              onAddCase={handleAddCustomCase}
              onExportReport={handleExportReport}
            />
          )}
        </main>
      </div>
    </div>
  );
}
