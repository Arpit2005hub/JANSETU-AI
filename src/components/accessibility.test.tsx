// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { BENCHMARK_TEST_CASES } from '../data/benchmarkDatasets';
import { aggregateEvaluationRun } from '../lib/metricsEngine';
import { AssistantRunRecord } from '../types/assistant';
import { DEFAULT_ACCURACY_TARGETS } from '../types/evaluation';
import { AssistantResultView } from './AssistantResultView';
import { DatasetsAndHistoryView } from './DatasetsAndHistoryView';
import { MultilingualCenterView } from './MultilingualCenterView';
import { OverviewView } from './OverviewView';
import { PlatformOverviewView } from './PlatformOverviewView';
import { ReportsAndHistoryView } from './ReportsAndHistoryView';
import { SettingsView } from './SettingsView';
import { VerificationCenterView } from './VerificationCenterView';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../lib/firebase', () => ({
  auth: null,
  db: null,
  googleAuthProvider: {},
  testFirestoreConnection: vi.fn().mockResolvedValue(false),
}));

function assertValidHeadingOrder(rootEl: HTMLElement) {
  const headings = Array.from(rootEl.querySelectorAll('h1, h2, h3, h4, h5, h6'));
  expect(headings.length).toBeGreaterThan(0);
  expect(headings[0].tagName).toBe('H1');
  let prevLevel = 1;
  for (const h of headings) {
    const level = Number(h.tagName.slice(1));
    expect(level).toBeLessThanOrEqual(prevLevel + 1);
    prevLevel = level;
  }
}

function assertAllFormFieldsAccessiblelyLabeled(rootEl: HTMLElement) {
  const fields = Array.from(
    rootEl.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      'input:not([type="hidden"]):not(.hidden), select, textarea',
    ),
  );
  for (const field of fields) {
    const hasAriaLabel = Boolean(
      field.getAttribute('aria-label')?.trim() || field.getAttribute('aria-labelledby')?.trim(),
    );
    const id = field.getAttribute('id');
    const hasHtmlLabel = Boolean(id && rootEl.querySelector(`label[for="${CSS.escape(id)}"]`));
    expect(hasAriaLabel || hasHtmlLabel).toBe(true);
  }
}

function makeSampleRecord(overrides: Partial<AssistantRunRecord> = {}): AssistantRunRecord {
  const longText = 'LongMultilingualVerificationSegmentWithoutSpaces_'.repeat(4) + ' اردو ٹیکسٹ';
  return {
    id: 'anl_test_1',
    title: 'Sample Civic & Multilingual Analysis',
    domain: 'civic',
    modality: 'text',
    workflowTask: 'general',
    inputLanguage: 'en',
    outputLanguage: 'ur',
    inputText: 'Check scholarship notice',
    attachmentNames: [],
    result: {
      isDemo: true,
      understanding: {
        detectedLanguage: 'en',
        intent: 'verify_scholarship_notice',
        domain: 'civic',
        secondaryDomains: ['education'],
        summary: 'Analyzed civic notice cleanly.',
      },
      extractedInfo: {
        entities: ['District Office', '2026-12-31'],
        dates: ['2026-12-31'],
        keyFacts: ['Submission closes Dec 31'],
        missingInformation: ['Applicant state code'],
      },
      aiAnalysis: {
        responseText: longText,
        translatedOutput: longText,
        originalLanguageText: 'Original English summary text for side-by-side check.',
        domainGuidanceNote: 'Confirm via official district portal.',
        safetyAlert: true,
      },
      evidenceAndReferences: {
        verificationStatus: 'PARTIALLY_SUPPORTED',
        verificationNotice: 'Not independently verified.',
        sources: [
          {
            title: 'District Circular',
            reliability: 'USER_SUPPLIED',
            note: 'User-provided document reference',
          },
        ],
        conflictingClaims: [],
      },
      confidenceAndLimitations: {
        confidenceLevel: 'MEDIUM',
        uncertaintyNotes: ['External portal check pending'],
        limitations: ['Sample response only'],
      },
      recommendedActions: {
        actions: ['Verify on official portal'],
        requiresUserApprovalBeforeAction: true,
      },
      nextSteps: ['Keep receipts ready'],
    },
    model: 'demo-mode',
    promptVersion: 'v1.1-high-recall',
    latencyMs: 12,
    tokensUsed: 0,
    estimatedCostUsd: 0,
    userApprovedAction: false,
    isDemo: true,
    createdAt: '2026-12-06T12:00:00.000Z',
    ...overrides,
  };
}

describe('WCAG 2.2 AA Accessibility, Focus Management & RTL Wrapping Suite', () => {
  let container: HTMLDivElement;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.dir = 'ltr';
    document.documentElement.lang = 'en';
    container = document.createElement('div');
    document.body.appendChild(container);

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/health')) {
        return new Response(
          JSON.stringify({
            status: 'ok',
            geminiConfigured: false,
            demoMode: true,
            supabaseConfigured: false,
            databaseRequired: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/telemetry')) {
        return new Response(
          JSON.stringify({
            totalRequests: 0,
            successfulRequests: 0,
            failedRequests: 0,
            successRatePct: 0,
            errorRatePct: 0,
            avgLatencyMs: 0,
            p90LatencyMs: 0,
            p95LatencyMs: 0,
            totalTokens: 0,
            estimatedCostUsd: 0,
            recentEntries: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    container.remove();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('enforces WCAG dialog focus management, aria-hidden background isolation, Tab trap, and focus restoration on mobile drawer', async () => {
    const root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(App));
    });

    const openBtn = container.querySelector('button[aria-label="Open navigation"]') as HTMLButtonElement;
    expect(openBtn).not.toBeNull();
    expect(openBtn.getAttribute('aria-expanded')).toBe('false');

    await act(async () => {
      openBtn.click();
    });

    expect(openBtn.getAttribute('aria-expanded')).toBe('true');
    const dialog = container.querySelector('[role="dialog"][aria-modal="true"]') as HTMLDivElement;
    expect(dialog).not.toBeNull();

    const closeBtn = dialog.querySelector('button[aria-label="Close navigation"]') as HTMLButtonElement;
    expect(document.activeElement).toBe(closeBtn);

    const mainLandmark = container.querySelector('main#main-content');
    const mainWrapper = mainLandmark?.parentElement;
    expect(mainWrapper?.getAttribute('aria-hidden')).toBe('true');

    // Shift+Tab from first focusable wraps to last focusable inside drawer
    const focusables = dialog.querySelectorAll<HTMLElement>('button:not([disabled])');
    const lastFocusable = focusables[focusables.length - 1];
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }));
    });
    expect(document.activeElement).toBe(lastFocusable);

    // Tab from last focusable wraps back to Close navigation
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    });
    expect(document.activeElement).toBe(closeBtn);

    // Escape closes dialog and restores focus back to Open navigation trigger
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(mainWrapper?.getAttribute('aria-hidden')).toBeNull();
    expect(document.activeElement).toBe(openBtn);

    await act(async () => {
      root.unmount();
    });
  });

  it('maintains valid heading hierarchy, labeled controls, and never shows LIVE GEMINI MEASURED on empty NOT_EVALUATED runs', async () => {
    const root = createRoot(container);

    const emptyRun = aggregateEvaluationRun({
      id: 'run_empty',
      suiteName: 'Empty Suite',
      runType: 'ALL',
      modelVersion: 'gemini-4-hydrogen',
      promptVersion: 'v1.1-high-recall',
      datasetVersion: 'v1',
      startedAt: '2026-12-06T00:00:00Z',
      completedAt: '2026-12-06T00:00:00Z',
      results: [],
    });

    await act(async () => {
      root.render(
        React.createElement(OverviewView, {
          activeRun: emptyRun,
          targets: DEFAULT_ACCURACY_TARGETS,
          isRunning: false,
          geminiConfigured: false,
          totalCatalogCases: BENCHMARK_TEST_CASES.length,
          onRunAllSuites: vi.fn(),
          onExportReport: vi.fn(),
          onNavigate: vi.fn(),
        }),
      );
    });
    assertValidHeadingOrder(container);
    expect(container.textContent).toContain('NOT EVALUATED');
    expect(container.textContent).not.toContain('LIVE GEMINI MEASURED');

    await act(async () => {
      root.render(
        React.createElement(PlatformOverviewView, {
          language: 'en',
          geminiConfigured: false,
          savedAnalyses: [],
          runs: [],
          telemetry: null,
          recentActivity: [{ id: '1', label: 'Demo run', time: '10:00' }],
          onNavigate: vi.fn(),
          onQuickLaunchAssistant: vi.fn(),
          onSelectReport: vi.fn(),
        }),
      );
    });
    assertValidHeadingOrder(container);
    assertAllFormFieldsAccessiblelyLabeled(container);

    await act(async () => {
      root.render(
        React.createElement(SettingsView, {
          language: 'ur',
          theme: 'dark',
          selectedModel: 'gemini-4-hydrogen',
          selectedPromptVersion: 'v1.1-high-recall',
          user: null,
          geminiConfigured: false,
          onChangeLanguage: vi.fn(),
          onChangeTheme: vi.fn(),
          onChangeModel: vi.fn(),
          onChangePromptVersion: vi.fn(),
          onSignIn: vi.fn(),
          onSignOut: vi.fn(),
        }),
      );
    });
    assertValidHeadingOrder(container);
    assertAllFormFieldsAccessiblelyLabeled(container);
    expect(container.textContent).toContain('Active Layout Direction: RTL');

    await act(async () => {
      root.render(
        React.createElement(DatasetsAndHistoryView, {
          cases: BENCHMARK_TEST_CASES,
          runs: [],
          activeRunId: null,
          isAuthenticated: false,
          onSelectRun: vi.fn(),
          onAddCase: vi.fn().mockResolvedValue(undefined),
          onExportReport: vi.fn(),
        }),
      );
    });
    assertValidHeadingOrder(container);
    assertAllFormFieldsAccessiblelyLabeled(container);
    expect(container.textContent).toContain('Synthetic:');
    expect(container.textContent).toContain('Expert-Reviewed:');

    await act(async () => {
      root.unmount();
    });
  });

  it('announces validation errors with role="alert" and renders RTL / long multilingual text with break-words wrapping', async () => {
    const root = createRoot(container);

    // 1. VerificationCenterView live error announcement & headings
    await act(async () => {
      root.render(
        React.createElement(VerificationCenterView, {
          globalLanguage: 'en',
          savedAnalyses: [],
          activeRun: null,
          geminiConfigured: false,
          selectedModel: 'gemini-4-hydrogen',
          selectedPromptVersion: 'v1.1-high-recall',
        }),
      );
    });
    assertValidHeadingOrder(container);
    assertAllFormFieldsAccessiblelyLabeled(container);

    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    await act(async () => {
      const nativeSetter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        'value',
      )?.set;
      nativeSetter?.call(textarea, '   ');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const form = container.querySelector('form') as HTMLFormElement;
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    const alertEl = container.querySelector('[role="alert"]');
    expect(alertEl?.textContent).toContain('Unstructured input text is required');

    // 2. MultilingualCenterView validation role="alert" & controls
    await act(async () => {
      root.render(
        React.createElement(MultilingualCenterView, {
          globalLanguage: 'en',
          selectedModel: 'gemini-4-hydrogen',
          geminiConfigured: false,
          onChangeGlobalLanguage: vi.fn(),
          onRecordActivity: vi.fn(),
        }),
      );
    });
    assertValidHeadingOrder(container);
    assertAllFormFieldsAccessiblelyLabeled(container);

    // 3. AssistantResultView RTL section & long string break-words wrapping + safety role="alert"
    const urRecord = makeSampleRecord({ outputLanguage: 'ur' });
    await act(async () => {
      root.render(
        React.createElement(AssistantResultView, {
          record: urRecord,
          globalLanguage: 'ur',
          showOriginalCompare: true,
          onToggleOriginalCompare: vi.fn(),
          onApproveAction: vi.fn(),
        }),
      );
    });
    const rtlSection = container.querySelector('section[dir="rtl"]');
    expect(rtlSection).not.toBeNull();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Safety');
    const wrappedParagraphs = Array.from(container.querySelectorAll('p.break-words'));
    expect(wrappedParagraphs.length).toBeGreaterThanOrEqual(2);
    expect(wrappedParagraphs.some((p) => p.textContent?.includes('اردو ٹیکسٹ'))).toBe(true);

    // 4. ReportsAndHistoryView long text wrapping + heading order
    await act(async () => {
      root.render(
        React.createElement(ReportsAndHistoryView, {
          globalLanguage: 'en',
          savedAnalyses: [urRecord],
          runs: [],
          selectedReportId: urRecord.id,
          onSelectReportId: vi.fn(),
          onDeleteAnalysis: vi.fn().mockResolvedValue(undefined),
          onApproveAction: vi.fn().mockResolvedValue(undefined),
          onExportEvalMarkdown: vi.fn(),
        }),
      );
    });
    assertValidHeadingOrder(container);
    assertAllFormFieldsAccessiblelyLabeled(container);
    const reportWrapped = Array.from(container.querySelectorAll('.break-words'));
    expect(reportWrapped.length).toBeGreaterThanOrEqual(2);
    expect(
      reportWrapped.some((el) => el.textContent?.includes('LongMultilingualVerificationSegment')),
    ).toBe(true);

    await act(async () => {
      root.unmount();
    });
  });
});
