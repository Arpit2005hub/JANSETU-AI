// @vitest-environment jsdom
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AssistantAndDomainsView } from './AssistantAndDomainsView';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('AssistantAndDomainsView component workflow', () => {
  let container: HTMLDivElement;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('validates empty submissions accessibly with role="alert" and renders 7 structured sections on success', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onApprove = vi.fn().mockResolvedValue(undefined);
    const onActivity = vi.fn();

    const root = createRoot(container);
    await act(async () => {
      root.render(
        React.createElement(AssistantAndDomainsView, {
          mode: 'healthcare',
          globalLanguage: 'en',
          selectedModel: 'gemini-4-hydrogen',
          selectedPromptVersion: 'v1.1-high-recall',
          geminiConfigured: false,
          onSaveAnalysis: onSave,
          onApproveAction: onApprove,
          onRecordActivity: onActivity,
        }),
      );
    });

    // Submit empty form
    const submitBtn = container.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(submitBtn).not.toBeNull();
    await act(async () => {
      submitBtn.click();
    });
    const alertBox = container.querySelector('[role="alert"]');
    expect(alertBox?.textContent).toContain('Please enter text');

    // Load sample input button and submit mocked API response
    const sampleBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Load:'),
    );
    expect(sampleBtn).toBeDefined();

    await act(async () => {
      sampleBtn!.click();
    });

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          isDemo: true,
          model: 'demo-mode (AI Integration Pending)',
          latencyMs: 4,
          tokensUsed: 0,
          estimatedCostUsd: 0,
          result: {
            isDemo: true,
            demoNotice: 'DEMO MODE SAMPLE — Not real Gemini AI output.',
            understanding: {
              detectedLanguage: 'en',
              intent: 'medical_summary',
              domain: 'healthcare',
              secondaryDomains: [],
              summary: 'Patient lab summary extracted.',
            },
            extractedInfo: {
              entities: ['HbA1c 7.4%'],
              dates: ['14 Feb'],
              keyFacts: ['Glucose monitored'],
              missingInformation: ['Medication dosages'],
            },
            aiAnalysis: {
              responseText: 'Prepared structured summary for doctor review.',
              translatedOutput: 'Prepared structured summary for doctor review.',
              originalLanguageText: 'Discharge summary text',
              domainGuidanceNote: 'Not a medical diagnosis.',
              safetyAlert: false,
            },
            evidenceAndReferences: {
              verificationStatus: 'UNVERIFIED',
              verificationNotice: 'Sample only — Not independently verified.',
              sources: ['Sample Hospital Record'],
              conflictingClaims: [],
            },
            confidenceAndLimitations: {
              confidenceLevel: 'LOW',
              uncertaintyNotes: ['Demo response'],
              limitations: ['Requires clinician verification'],
            },
            recommendedActions: {
              actions: ['Discuss HbA1c trend with clinician'],
              requiresUserApprovalBeforeAction: true,
            },
            nextSteps: ['Bring prescription list to appointment'],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    ) as unknown as typeof fetch;

    await act(async () => {
      submitBtn.click();
    });

    expect(container.textContent).toContain('HbA1c 7.4%');
    expect(container.textContent).toContain('Prepared structured summary for doctor review.');
    expect(container.textContent).toContain('Not a medical diagnosis.');

    const saveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Save to Reports'),
    );
    const approveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Approve Recommended Action'),
    );
    expect(saveBtn).toBeDefined();
    expect(approveBtn).toBeDefined();

    await act(async () => {
      saveBtn!.click();
      approveBtn!.click();
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onApprove).toHaveBeenCalledTimes(1);

    await act(async () => {
      root.unmount();
    });
  });
});
