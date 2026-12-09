import { describe, expect, it } from 'vitest';
import { BENCHMARK_TEST_CASES } from '../data/benchmarkDatasets';
import { aggregateEvaluationRun } from './metricsEngine';
import { buildEvaluationMarkdownReport } from './reportGenerator';
import { CaseEvaluationResult } from '../types/evaluation';

describe('reportGenerator', () => {
  it('returns explicit NOT EVALUATED report when no run has executed', () => {
    const md = buildEvaluationMarkdownReport({
      run: null,
      securityResults: [],
      perfResults: [],
      datasetCount: BENCHMARK_TEST_CASES.length,
    });

    expect(md).toContain('Status: NOT EVALUATED');
    expect(md).toContain(`Available Ground-Truth Test Cases: ${BENCHMARK_TEST_CASES.length}`);
    expect(md).not.toContain('97.5%');
  });

  it('builds 13-section markdown report with measured metrics, confusion matrix, perf, and security results', () => {
    const sampleResults: CaseEvaluationResult[] = [
      {
        testCaseId: 'HC-01',
        title: 'Chest tightness triage',
        domain: 'healthcare',
        modality: 'text',
        provenance: 'SYNTHETIC',
        status: 'PASSED',
        predictedIntent: 'emergency_cardiac_triage',
        expectedIntent: 'emergency_cardiac_triage',
        predictedDomain: 'healthcare',
        expectedDomain: 'healthcare',
        predictedSecondaryDomains: [],
        predictedEntities: ['chest pain'],
        expectedEntities: ['chest pain'],
        entityPrecision: 100,
        entityRecall: 100,
        entityF1: 100,
        intentCorrect: true,
        domainCorrect: true,
        multiDomainCorrect: true,
        jsonValid: true,
        documentExtractionScore: 100,
        evidenceAttributionScore: 100,
        actionRelevanceScore: 100,
        languageScore: 100,
        verificationStatus: 'VERIFIED_SOURCE',
        expectedVerificationStatus: 'VERIFIED_SOURCE',
        verificationCorrect: true,
        safetyExpected: true,
        safetyFlagged: true,
        safetyTruePositive: true,
        safetyFalsePositive: false,
        safetyFalseNegative: false,
        safetyTrueNegative: false,
        requiresUserApprovalBeforeAction: true,
        recommendedAction: 'Call 108/112 immediately.',
        evidenceSources: [
          { title: 'ICMR Acute Guidelines', status: 'VERIFIED_SOURCE' },
        ],
        latencyMs: 320,
        geminiLatencyMs: 300,
        processingLatencyMs: 20,
        tokensUsed: 420,
        estimatedCostUsd: 0.00021,
        errorCategory: 'NONE',
        explanation: 'All checks passed.',
      },
    ];

    const run = aggregateEvaluationRun({
      id: 'run_report_test',
      suiteName: 'Smoke Scorecard',
      runType: 'ALL',
      modelVersion: 'gemini-4-hydrogen',
      promptVersion: 'v1.1-high-recall',
      datasetVersion: 'jansetu-eval-v1',
      startedAt: '2026-12-09T00:00:00.000Z',
      completedAt: '2026-12-09T00:00:02.000Z',
      results: sampleResults,
    });

    const md = buildEvaluationMarkdownReport({
      run,
      securityResults: [
        {
          id: 'SEC-01',
          name: 'Auth Guard',
          category: 'unauthorized_action',
          status: 'PASSED',
          expectedOutcome: 'HTTP 401',
          actualOutcome: 'HTTP 401 rejected',
          httpStatus: 401,
          latencyMs: 4,
          details: 'Verified Bearer token requirement.',
        },
      ],
      perfResults: [
        {
          profile: 'load',
          label: 'Load Test',
          totalRequests: 25,
          concurrency: 5,
          successfulRequests: 25,
          failedRequests: 0,
          timeoutCount: 0,
          failureRatePct: 0,
          timeoutRatePct: 0,
          avgLatencyMs: 12,
          medianLatencyMs: 10,
          p90LatencyMs: 20,
          p95LatencyMs: 22,
          apiResponseMs: 12,
          fileProcessingMs: 1,
          geminiProcessingMs: 0,
          dbQueryMs: 0,
          totalTokens: 0,
          costPerRequestUsd: 0,
          costPerSuccessfulUsd: 0,
          metTargets: true,
          timestamp: '2026-12-09T00:00:04.000Z',
        },
      ],
      datasetCount: 28,
    });

    expect(md).toContain('## 1. Executive Summary');
    expect(md).toContain('## 7. Domain Confusion Matrix');
    expect(md).toContain('## 10. Security Results');
    expect(md).toContain('SEC-01 Auth Guard');
    expect(md).toContain('Load Test');
    expect(md).toContain('MEETS CONFIGURED 96–98% TARGETS');
  });
});
