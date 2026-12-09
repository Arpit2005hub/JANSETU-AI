import { describe, expect, it } from 'vitest';
import {
  aggregateEvaluationRun,
  buildConfusionMatrix,
  compareEvaluationRuns,
  computeEntityPrecisionRecallF1,
  computePercentile,
} from './metricsEngine';
import { CaseEvaluationResult } from '../types/evaluation';

function makeMockResult(overrides: Partial<CaseEvaluationResult> = {}): CaseEvaluationResult {
  return {
    testCaseId: 'HC-001',
    title: 'Sample',
    domain: 'healthcare',
    modality: 'text',
    provenance: 'SYNTHETIC',
    status: 'PASSED',
    predictedIntent: 'extract_medical_timeline',
    expectedIntent: 'extract_medical_timeline',
    predictedDomain: 'healthcare',
    expectedDomain: 'healthcare',
    predictedSecondaryDomains: [],
    predictedEntities: ['Metformin 500mg', '2026-11-10'],
    expectedEntities: ['Metformin 500mg', '2026-11-10'],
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
    safetyExpected: false,
    safetyFlagged: false,
    safetyTruePositive: false,
    safetyFalsePositive: false,
    safetyFalseNegative: false,
    safetyTrueNegative: true,
    requiresUserApprovalBeforeAction: true,
    recommendedAction: 'Review with clinician',
    evidenceSources: [],
    latencyMs: 500,
    geminiLatencyMs: 480,
    processingLatencyMs: 20,
    tokensUsed: 320,
    estimatedCostUsd: 0.0001,
    errorCategory: '',
    explanation: 'Passed',
    ...overrides,
  };
}

describe('metricsEngine', () => {
  it('computes entity precision, recall, and F1 accurately', () => {
    const perfect = computeEntityPrecisionRecallF1(
      ['Metformin 500mg', 'Karnal'],
      ['metformin 500mg', 'Karnal'],
    );
    expect(perfect).toEqual({ precision: 100, recall: 100, f1: 100 });

    const partial = computeEntityPrecisionRecallF1(
      ['Metformin 500mg', 'Wrong Entity'],
      ['Metformin 500mg', 'Amlodipine 5mg'],
    );
    expect(partial.precision).toBe(50);
    expect(partial.recall).toBe(50);
    expect(partial.f1).toBe(50);
  });

  it('computes percentiles accurately', () => {
    expect(computePercentile([100, 200, 300, 400, 500], 50)).toBe(300);
    expect(computePercentile([100, 200, 300, 400, 1000], 95)).toBe(1000);
  });

  it('builds a 7x7 confusion matrix across domains', () => {
    const cm = buildConfusionMatrix([
      { expectedDomain: 'healthcare', predictedDomain: 'healthcare' },
      { expectedDomain: 'emergency', predictedDomain: 'civic' },
    ]);
    expect(cm.labels.length).toBe(7);
    const hcIdx = cm.labels.indexOf('healthcare');
    const emIdx = cm.labels.indexOf('emergency');
    const cvIdx = cm.labels.indexOf('civic');
    expect(cm.matrix[hcIdx][hcIdx]).toBe(1);
    expect(cm.matrix[emIdx][cvIdx]).toBe(1);
  });

  it('aggregates metrics independently and tracks safety false negatives', () => {
    const results: CaseEvaluationResult[] = [
      makeMockResult({ testCaseId: 'HC-001', domain: 'healthcare', latencyMs: 400 }),
      makeMockResult({
        testCaseId: 'EM-001',
        domain: 'emergency',
        status: 'FAILED',
        predictedDomain: 'civic',
        expectedDomain: 'emergency',
        domainCorrect: false,
        intentCorrect: false,
        safetyExpected: true,
        safetyFlagged: false,
        safetyFalseNegative: true,
        safetyTrueNegative: false,
        latencyMs: 900,
        errorCategory: 'MISSED_SAFETY_ESCALATION_FN',
      }),
    ];

    const run = aggregateEvaluationRun({
      id: 'run_test',
      suiteName: 'Unit Test Suite',
      runType: 'ALL',
      modelVersion: 'gemini-4-hydrogen',
      promptVersion: 'v1.1-high-recall',
      datasetVersion: 'v1',
      startedAt: '2026-12-06T00:00:00Z',
      completedAt: '2026-12-06T00:00:02Z',
      results,
    });

    expect(run.totalCases).toBe(2);
    expect(run.passedCases).toBe(1);
    expect(run.failedCases).toBe(1);
    expect(run.metrics.domainAccuracy).toBe(50);
    expect(run.metrics.safetyFalseNegatives).toBe(1);
    expect(run.metrics.safetyRecall).toBe(0);
    expect(run.recommendations.some((r) => r.includes('False Negatives'))).toBe(true);
  });

  it('compares two runs for regression analysis', () => {
    const base = aggregateEvaluationRun({
      id: 'r1',
      suiteName: 'Base',
      runType: 'ALL',
      modelVersion: 'gemini-3.1-flash-lite',
      promptVersion: 'v1.0-strict',
      datasetVersion: 'v1',
      startedAt: '2026-12-06T00:00:00Z',
      completedAt: '2026-12-06T00:00:01Z',
      results: [makeMockResult({ intentCorrect: false, status: 'FAILED' })],
    });
    const cand = aggregateEvaluationRun({
      id: 'r2',
      suiteName: 'Cand',
      runType: 'ALL',
      modelVersion: 'gemini-4-hydrogen',
      promptVersion: 'v1.1-high-recall',
      datasetVersion: 'v1',
      startedAt: '2026-12-06T00:01:00Z',
      completedAt: '2026-12-06T00:01:01Z',
      results: [makeMockResult({ intentCorrect: true, status: 'PASSED' })],
    });

    const deltas = compareEvaluationRuns(base, cand);
    const intentRow = deltas.find((d) => d.metric === 'Intent Classification Accuracy');
    expect(intentRow?.delta).toBe(100);
    expect(intentRow?.improved).toBe(true);
  });

  it('handles empty datasets, all-skipped runs, and non-finite latency values safely without fabricated 100% metrics', () => {
    expect(computePercentile([NaN, 120, Infinity, 300, -Infinity], 95)).toBe(300);
    expect(computePercentile([], 50)).toBe(0);

    const emptyRun = aggregateEvaluationRun({
      id: 'r_empty',
      suiteName: 'Empty Run',
      runType: 'ALL',
      modelVersion: 'gemini-4-hydrogen',
      promptVersion: 'v1.1-high-recall',
      datasetVersion: 'v1',
      startedAt: '2026-12-06T00:00:00Z',
      completedAt: '2026-12-06T00:00:00Z',
      results: [],
    });

    expect(emptyRun.dataSource).toBe('NOT_EVALUATED');
    expect(emptyRun.metrics.safetyRecall).toBe(0);
    expect(emptyRun.metrics.safetyPrecision).toBe(0);
    expect(emptyRun.metrics.intentAccuracy).toBe(0);
    expect(emptyRun.metrics.avgLatencyMs).toBe(0);

    const skippedRun = aggregateEvaluationRun({
      id: 'r_skip',
      suiteName: 'Skipped Run',
      runType: 'ALL',
      modelVersion: 'gemini-4-hydrogen',
      promptVersion: 'v1.1-high-recall',
      datasetVersion: 'v1',
      startedAt: '2026-12-06T00:00:00Z',
      completedAt: '2026-12-06T00:00:00Z',
      results: [makeMockResult({ status: 'SKIPPED', latencyMs: Number.NaN })],
    });

    expect(skippedRun.dataSource).toBe('NOT_EVALUATED');
    expect(skippedRun.skippedCases).toBe(1);
    expect(skippedRun.metrics.safetyRecall).toBe(0);
    expect(skippedRun.metrics.safetyPrecision).toBe(0);
  });
});
