import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  Activity,
  Bell,
  Bot,
  Car,
  FileText,
  FlaskConical,
  Globe,
  GraduationCap,
  HeartPulse,
  Landmark,
  Languages,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Newspaper,
  Settings,
  ShieldCheck,
  Siren,
  Sprout,
  Sun,
  X,
} from 'lucide-react';
import {
  PlatformOverviewView,
  TelemetrySummary,
} from './components/PlatformOverviewView';
import { BENCHMARK_TEST_CASES } from './data/benchmarkDatasets';
import {
  getLanguageMeta,
  getTranslation,
  SUPPORTED_LANGUAGES,
} from './i18n/translations';
import {
  executeEvaluationRun,
  fetchHealth,
  fetchTelemetry,
} from './lib/apiClient';
import { downloadBlobFile } from './lib/fileUtils';
import {
  auth,
  googleAuthProvider,
  testFirestoreConnection,
} from './lib/firebase';
import {
  approveAnalysisActionInFirestore,
  deleteSavedAnalysisFromFirestore,
  loadCustomDatasetCasesFromFirestore,
  loadSavedAnalysesFromFirestore,
  loadTestRunsFromFirestore,
  saveAnalysisToFirestore,
  saveCustomDatasetCaseToFirestore,
  saveTestRunToFirestore,
  syncUserProfile,
} from './lib/firestoreStore';
import { buildEvaluationMarkdownReport } from './lib/reportGenerator';

const AssistantAndDomainsView = lazy(() =>
  import('./components/AssistantAndDomainsView').then((m) => ({
    default: m.AssistantAndDomainsView,
  })),
);
const EvaluationLabView = lazy(() =>
  import('./components/EvaluationLabView').then((m) => ({
    default: m.EvaluationLabView,
  })),
);
const MultilingualCenterView = lazy(() =>
  import('./components/MultilingualCenterView').then((m) => ({
    default: m.MultilingualCenterView,
  })),
);
const PerformanceView = lazy(() =>
  import('./components/PerformanceView').then((m) => ({
    default: m.PerformanceView,
  })),
);
const ReportsAndHistoryView = lazy(() =>
  import('./components/ReportsAndHistoryView').then((m) => ({
    default: m.ReportsAndHistoryView,
  })),
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({
    default: m.SettingsView,
  })),
);
const VerificationCenterView = lazy(() =>
  import('./components/VerificationCenterView').then((m) => ({
    default: m.VerificationCenterView,
  })),
);
import {
  AssistantRunRecord,
  LanguageCode,
  PageId,
} from './types/assistant';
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

const SIDEBAR_GROUPS: Array<{
  title: string;
  items: Array<{ id: PageId; icon: typeof LayoutDashboard }>;
}> = [
  {
    title: 'Platform',
    items: [
      { id: 'overview', icon: LayoutDashboard },
      { id: 'assistant', icon: Bot },
    ],
  },
  {
    title: 'Domain Intelligence',
    items: [
      { id: 'healthcare', icon: HeartPulse },
      { id: 'agriculture', icon: Sprout },
      { id: 'education', icon: GraduationCap },
      { id: 'emergency', icon: Siren },
      { id: 'traffic', icon: Car },
      { id: 'civic', icon: Landmark },
      { id: 'news', icon: Newspaper },
    ],
  },
  {
    title: 'Language, Trust & Ops',
    items: [
      { id: 'multilingual', icon: Languages },
      { id: 'verification', icon: ShieldCheck },
      { id: 'evaluation', icon: FlaskConical },
      { id: 'performance', icon: Activity },
      { id: 'reports', icon: FileText },
      { id: 'settings', icon: Settings },
    ],
  },
];

const STORAGE_LANG_KEY = 'jansetu_language_v1';
const STORAGE_THEME_KEY = 'jansetu_theme_v1';

interface NotificationItem {
  id: string;
  message: string;
  time: string;
  unread: boolean;
}

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Language & Theme preferences (persisted in localStorage + Firestore)
  const [language, setLanguage] = useState<LanguageCode>(() => {
    const saved = localStorage.getItem(STORAGE_LANG_KEY) as LanguageCode | null;
    return saved && SUPPORTED_LANGUAGES.some((l) => l.code === saved) ? saved : 'en';
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(STORAGE_THEME_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  });

  // Quick launcher handoff into Universal AI Assistant
  const [assistantInitialQuery, setAssistantInitialQuery] = useState<{
    text: string;
    domainMode: 'auto' | DomainId;
    key: number;
  } | null>(null);

  // Notifications & Recent Activity
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [recentActivity, setRecentActivity] = useState<
    Array<{ id: string; label: string; time: string }>
  >([]);

  // Backend capability & telemetry state
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetrySummary | null>(null);
  const [selectedModel, setSelectedModel] = useState('gemini-4-hydrogen');
  const [selectedPromptVersion, setSelectedPromptVersion] = useState('v1.1-high-recall');

  // Firebase auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Application data state (saved analyses + evaluation runs)
  const [savedAnalyses, setSavedAnalyses] = useState<AssistantRunRecord[]>([]);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [catalogCases, setCatalogCases] = useState<TestCase[]>(BENCHMARK_TEST_CASES);
  const [runs, setRuns] = useState<EvaluationRun[]>([]);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [securityResults, setSecurityResults] = useState<SecurityTestResult[]>([]);
  const [perfResults, setPerfResults] = useState<PerformanceBenchmarkProfileResult[]>([]);

  const [isRunningEval, setIsRunningEval] = useState(false);
  const [evalBannerError, setEvalBannerError] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const t = getTranslation(language);
  const langMeta = getLanguageMeta(language);
  const mobileNavId = useId();
  const notifPanelId = useId();
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);
  const mobileCloseBtnRef = useRef<HTMLButtonElement>(null);
  const wasMobileMenuOpenRef = useRef(false);

  // Apply RTL/LTR & Dark Mode on document root
  useEffect(() => {
    document.documentElement.dir = langMeta.dir;
    document.documentElement.lang = language === 'hinglish' ? 'hi' : language;
    localStorage.setItem(STORAGE_LANG_KEY, language);
  }, [language, langMeta.dir]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem(STORAGE_THEME_KEY, theme);
  }, [theme]);

  // Manage mobile drawer focus on open/close (WCAG 2.2 AA dialog focus management)
  useEffect(() => {
    if (mobileMenuOpen) {
      wasMobileMenuOpenRef.current = true;
      mobileCloseBtnRef.current?.focus();
    } else if (wasMobileMenuOpenRef.current) {
      wasMobileMenuOpenRef.current = false;
      menuTriggerRef.current?.focus();
    }
  }, [mobileMenuOpen]);

  // Close mobile drawer or notifications panel via Escape key + trap Tab inside mobile drawer
  useEffect(() => {
    if (!mobileMenuOpen && !notifOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setNotifOpen(false);
        return;
      }
      if (e.key === 'Tab' && mobileMenuOpen && mobileDrawerRef.current) {
        const focusable = Array.from(
          mobileDrawerRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen, notifOpen]);

  const recordActivity = useCallback((label: string) => {
    const time = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    const id = `act_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setRecentActivity((prev) => [{ id, label, time }, ...prev].slice(0, 20));
    setNotifications((prev) => [{ id, message: label, time, unread: true }, ...prev].slice(0, 20));
  }, []);

  const refreshTelemetry = useCallback(async () => {
    try {
      const data = await fetchTelemetry();
      setTelemetry(data);
    } catch {
      // Ignore offline telemetry fetch errors
    }
  }, []);

  // Boot health & telemetry check
  useEffect(() => {
    const controller = new AbortController();
    testFirestoreConnection().catch(() => {});
    fetchHealth(controller.signal)
      .then((data) => {
        setGeminiConfigured(Boolean(data.geminiConfigured));
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setGeminiConfigured(false);
        }
      });
    refreshTelemetry();
    return () => controller.abort();
  }, [refreshTelemetry]);

  // Auth listener & Firestore sync (safe when optional DB credentials are absent)
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser && nextUser.emailVerified) {
        try {
          const prefs = await syncUserProfile();
          if (
            prefs?.preferredLanguage &&
            SUPPORTED_LANGUAGES.some((l) => l.code === prefs.preferredLanguage)
          ) {
            setLanguage(prefs.preferredLanguage as LanguageCode);
          }
          if (prefs?.preferredTheme === 'light' || prefs?.preferredTheme === 'dark') {
            setTheme(prefs.preferredTheme);
          }

          const [storedAnalyses, storedCases, storedRuns] = await Promise.all([
            loadSavedAnalysesFromFirestore(),
            loadCustomDatasetCasesFromFirestore(),
            loadTestRunsFromFirestore(BENCHMARK_TEST_CASES),
          ]);

          if (storedAnalyses.length > 0) {
            setSavedAnalyses((prev) => {
              const ids = new Set(prev.map((a) => a.id));
              return [...prev, ...storedAnalyses.filter((a) => !ids.has(a.id))];
            });
          }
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
            err instanceof Error ? err.message : 'Unable to sync records from Firestore.',
          );
        }
      }
    });
    return unsub;
  }, []);

  const handleLanguageChange = async (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    if (user && user.emailVerified) {
      syncUserProfile({ preferredLanguage: nextLang }).catch(() => {});
    }
  };

  const handleThemeChange = async (nextTheme: 'light' | 'dark') => {
    setTheme(nextTheme);
    if (user && user.emailVerified) {
      syncUserProfile({ preferredTheme: nextTheme }).catch(() => {});
    }
  };

  const handleSignIn = async () => {
    setAuthError(null);
    if (!auth) {
      setAuthError('Cloud Sign-In is optional and not configured in this deployment.');
      return;
    }
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
    }
  };

  const handleSignOut = async () => {
    if (!auth) return;
    await signOut(auth);
  };

  const activeRun = runs.find((r) => r.id === activeRunId) ?? runs[0] ?? null;

  const handleSaveAnalysis = async (record: AssistantRunRecord) => {
    setSavedAnalyses((prev) => [record, ...prev.filter((r) => r.id !== record.id)]);
    setSelectedReportId(record.id);
    if (user && user.emailVerified) {
      try {
        await saveAnalysisToFirestore(record);
        setSyncNotice(`Analysis "${record.title.slice(0, 32)}" synced to Firestore.`);
      } catch (err) {
        setSyncNotice(
          err instanceof Error ? err.message : 'Saved locally; Firestore sync failed.',
        );
      }
    } else {
      setSyncNotice('Saved for current session. Sign in with Google to persist reports to Firestore.');
    }
    refreshTelemetry();
  };

  const handleApproveAction = async (recordId: string) => {
    setSavedAnalyses((prev) =>
      prev.map((r) => (r.id === recordId ? { ...r, userApprovedAction: true } : r)),
    );
    if (user && user.emailVerified) {
      approveAnalysisActionInFirestore(recordId).catch(() => {});
    }
  };

  const handleDeleteAnalysis = async (recordId: string) => {
    setSavedAnalyses((prev) => prev.filter((r) => r.id !== recordId));
    if (selectedReportId === recordId) setSelectedReportId(null);
    if (user && user.emailVerified) {
      try {
        await deleteSavedAnalysisFromFirestore(recordId);
        setSyncNotice('Report deleted from Firestore.');
      } catch (err) {
        setSyncNotice(
          err instanceof Error ? err.message : 'Deleted locally; Firestore deletion failed.',
        );
      }
    }
  };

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

      const run = await executeEvaluationRun({
        suiteName: params.suiteName,
        runType: params.runType,
        domain: params.domain,
        modality: params.modality,
        model: selectedModel,
        promptVersion: selectedPromptVersion,
        customCases: customCasesToInclude,
        targets: DEFAULT_ACCURACY_TARGETS,
      });

      setRuns((prev) => [run, ...prev]);
      setActiveRunId(run.id);
      recordActivity(`Completed ${run.suiteName} (${run.passedCases}/${run.totalCases} pass)`);
      refreshTelemetry();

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
    downloadBlobFile(
      md,
      'text/markdown;charset=utf-8',
      `jansetu-evaluation-report-${activeRun?.id ?? 'not-evaluated'}.md`,
    );
  };

  const unreadCount = notifications.filter((n) => n.unread).length;
  const currentSectionTitle = t.nav[activePage];

  const renderNavLinks = (closeOnSelect: boolean, navLabel: string) => (
    <nav aria-label={navLabel} className="flex-1 p-3 space-y-5 overflow-y-auto">
      {SIDEBAR_GROUPS.map((group) => (
        <div key={group.title}>
          <div className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {group.title}
          </div>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    setActivePage(item.id);
                    if (closeOnSelect) setMobileMenuOpen(false);
                  }}
                  className={`w-full px-3 py-2 text-xs font-medium rounded-md flex items-center gap-2.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    active
                      ? 'bg-slate-900 dark:bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t.nav[item.id]}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const isDomainPage = (
    page: PageId,
  ): page is DomainId =>
    page === 'healthcare' ||
    page === 'agriculture' ||
    page === 'education' ||
    page === 'emergency' ||
    page === 'traffic' ||
    page === 'civic' ||
    page === 'news';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Skip to Main Content Link for Keyboard & Screen Reader Users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-[60] focus:px-3 focus:py-2 focus:rounded-md focus:bg-slate-900 focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside
        aria-hidden={mobileMenuOpen || undefined}
        className="hidden lg:flex lg:flex-col w-64 bg-white dark:bg-slate-900 border-e border-slate-200 dark:border-slate-800 shrink-0 no-print"
      >
        <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-md bg-slate-900 dark:bg-blue-600 text-white flex items-center justify-center font-mono text-xs font-bold shrink-0">
              JS
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
                JANSETU AI
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                16 Languages · 7 Domains
              </div>
            </div>
          </div>
        </div>

        {renderNavLinks(false, 'Primary Navigation')}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          ref={mobileDrawerRef}
          id={mobileNavId}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
          className="fixed inset-0 z-50 lg:hidden flex no-print"
        >
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-full bg-white dark:bg-slate-900 h-full border-e border-slate-200 dark:border-slate-800 flex flex-col z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                JANSETU AI
              </span>
              <button
                ref={mobileCloseBtnRef}
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-1 text-slate-600 dark:text-slate-300 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            {renderNavLinks(true, 'Mobile Navigation')}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div aria-hidden={mobileMenuOpen || undefined} className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-3 shrink-0 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              ref={menuTriggerRef}
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              aria-expanded={mobileMenuOpen}
              aria-controls={mobileNavId}
              className="lg:hidden p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              <span>JANSETU AI</span>
              <span className="mx-1.5" aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {currentSectionTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* AI Integration Status Badge */}
            {geminiConfigured === false && (
              <button
                type="button"
                onClick={() => setActivePage('settings')}
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono font-medium rounded border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap"
                title="Demo Mode active. Gemini API integration can be enabled later via backend environment variables."
              >
                <span>AI Integration Pending · Demo Mode</span>
              </button>
            )}

            {/* Global 16-Language Selector */}
            <div className="relative inline-flex items-center">
              <Globe className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute start-2.5 pointer-events-none" aria-hidden="true" />
              <select
                aria-label="Global language selector"
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value as LanguageCode)}
                className="ps-8 pe-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100 max-w-[140px] sm:max-w-[160px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeName} ({l.code.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            {/* Theme Switcher */}
            <button
              type="button"
              onClick={() => handleThemeChange(theme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle Light/Dark theme"
              aria-pressed={theme === 'dark'}
              className="p-1.5 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" aria-hidden="true" />
              )}
            </button>

            {/* Notifications Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
                }}
                aria-label={t.common.notifications}
                aria-expanded={notifOpen}
                aria-controls={notifPanelId}
                className="p-1.5 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 relative"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -end-1 px-1 min-w-[16px] h-4 rounded-full bg-blue-600 text-white text-[10px] font-mono flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  id={notifPanelId}
                  role="region"
                  aria-label={t.common.notifications}
                  className="absolute end-0 mt-2 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-lg z-40 p-3 text-xs"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {t.common.notifications}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifications([])}
                      className="text-[11px] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                    >
                      {t.common.clearAll}
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <div className="py-4 text-center text-slate-500 dark:text-slate-400">
                      No recent notifications.
                    </div>
                  ) : (
                    <ul className="mt-2 space-y-2 max-h-56 overflow-y-auto">
                      {notifications.map((n) => (
                        <li
                          key={n.id}
                          className="text-slate-700 dark:text-slate-300 flex items-start justify-between gap-2"
                        >
                          <span>{n.message}</span>
                          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                            {n.time}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* User Profile / Google Sign-In */}
            {authReady &&
              (user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden md:inline max-w-[120px] truncate">
                    {user.email}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{t.common.signIn}</span>
                </button>
              ))}

            {/* Primary CTA */}
            <button
              type="button"
              onClick={() => setActivePage('assistant')}
              className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-md hover:bg-slate-800 dark:hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Bot className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Universal AI</span>
            </button>
          </div>
        </header>

        {/* Feedback / Error Notices */}
        {(evalBannerError || authError || syncNotice) && (
          <div className="px-4 lg:px-6 pt-4 space-y-2 no-print">
            {evalBannerError && (
              <div
                role="alert"
                className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-md text-xs text-red-800 dark:text-red-200"
              >
                {evalBannerError}
              </div>
            )}
            {authError && (
              <div
                role="alert"
                className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-md text-xs text-red-800 dark:text-red-200"
              >
                {authError}
              </div>
            )}
            {syncNotice && (
              <div
                role="status"
                aria-live="polite"
                className="p-3 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md text-xs text-slate-700 dark:text-slate-300 flex items-center justify-between"
              >
                <span>{syncNotice}</span>
                <button
                  type="button"
                  onClick={() => setSyncNotice(null)}
                  className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white ms-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>
        )}

        {/* Active Page Viewport (15 Functional Pages) */}
        <main id="main-content" tabIndex={-1} className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto focus:outline-none">
          <Suspense
            fallback={
              <div
                role="status"
                aria-live="polite"
                className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-600 dark:text-slate-300"
              >
                Loading workspace...
              </div>
            }
          >
            {activePage === 'overview' && (
              <PlatformOverviewView
                language={language}
                geminiConfigured={geminiConfigured}
                savedAnalyses={savedAnalyses}
                runs={runs}
                telemetry={telemetry}
                recentActivity={recentActivity}
                onNavigate={setActivePage}
                onQuickLaunchAssistant={(text, domainMode) => {
                  setAssistantInitialQuery({ text, domainMode, key: Date.now() });
                  setActivePage('assistant');
                }}
                onSelectReport={(rec) => {
                  setSelectedReportId(rec.id);
                  setActivePage('reports');
                }}
              />
            )}

            {(activePage === 'assistant' || isDomainPage(activePage)) && (
              <AssistantAndDomainsView
                mode={activePage}
                globalLanguage={language}
                selectedModel={selectedModel}
                selectedPromptVersion={selectedPromptVersion}
                geminiConfigured={geminiConfigured}
                initialQuery={assistantInitialQuery}
                onSaveAnalysis={handleSaveAnalysis}
                onApproveAction={handleApproveAction}
                onRecordActivity={recordActivity}
              />
            )}

            {activePage === 'multilingual' && (
              <MultilingualCenterView
                globalLanguage={language}
                selectedModel={selectedModel}
                geminiConfigured={geminiConfigured}
                onChangeGlobalLanguage={handleLanguageChange}
                onRecordActivity={recordActivity}
              />
            )}

            {activePage === 'verification' && (
              <VerificationCenterView
                globalLanguage={language}
                savedAnalyses={savedAnalyses}
                activeRun={activeRun}
                geminiConfigured={geminiConfigured}
                selectedModel={selectedModel}
                selectedPromptVersion={selectedPromptVersion}
              />
            )}

            {activePage === 'evaluation' && (
              <EvaluationLabView
                activeRun={activeRun}
                runs={runs}
                catalogCases={catalogCases}
                securityResults={securityResults}
                isRunningEval={isRunningEval}
                geminiConfigured={geminiConfigured}
                isAuthenticated={Boolean(user && user.emailVerified)}
                onExecuteEvaluation={executeEvaluation}
                onSelectRun={setActiveRunId}
                onAddCase={handleAddCustomCase}
                onUpdateSecurityResults={setSecurityResults}
                onExportReport={handleExportReport}
              />
            )}

            {activePage === 'performance' && (
              <PerformanceView
                activeRun={activeRun}
                perfResults={perfResults}
                telemetry={telemetry}
                onRefreshTelemetry={refreshTelemetry}
                onAddPerfResult={(res) => {
                  setPerfResults((prev) => [res, ...prev]);
                  recordActivity(`Completed ${res.label} (${res.p95LatencyMs} ms P95)`);
                }}
                geminiConfigured={geminiConfigured}
              />
            )}

            {activePage === 'reports' && (
              <ReportsAndHistoryView
                globalLanguage={language}
                savedAnalyses={savedAnalyses}
                runs={runs}
                selectedReportId={selectedReportId}
                onSelectReportId={setSelectedReportId}
                onDeleteAnalysis={handleDeleteAnalysis}
                onApproveAction={handleApproveAction}
                onExportEvalMarkdown={handleExportReport}
              />
            )}

            {activePage === 'settings' && (
              <SettingsView
                language={language}
                theme={theme}
                selectedModel={selectedModel}
                selectedPromptVersion={selectedPromptVersion}
                user={user}
                geminiConfigured={geminiConfigured}
                onChangeLanguage={handleLanguageChange}
                onChangeTheme={handleThemeChange}
                onChangeModel={setSelectedModel}
                onChangePromptVersion={setSelectedPromptVersion}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
              />
            )}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
