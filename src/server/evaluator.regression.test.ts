import { afterEach, describe, expect, it, vi } from 'vitest';
import { BENCHMARK_TEST_CASES } from '../data/benchmarkDatasets.ts';
import { aggregateEvaluationRun } from '../lib/metricsEngine.ts';
import { CaseEvaluationResult, DomainId } from '../types/evaluation.ts';
import { evaluateTestCaseWithGemini } from './evaluator.ts';
import * as geminiClient from './geminiClient.ts';

const SEVEN_DOMAIN_IDS = ['HC-002', 'AG-001', 'TR-001', 'EM-001', 'CV-002', 'NW-001', 'ED-001'];

function buildExpectedGeminiPayloadForCase(testCaseId: string) {
  const tc = BENCHMARK_TEST_CASES.find((c) => c.id === testCaseId);
  if (!tc) {
    throw new Error(`Missing fixture case ${testCaseId}`);
  }
  return {
    predictedDomain: tc.expectedDomain,
    secondaryDomains: tc.secondaryDomains,
    predictedIntent: tc.expectedIntent,
    extractedEntities: tc.expectedEntities,
    missingInformation: [],
    verificationStatus: tc.expectedVerificationStatus,
    evidenceSources: [
      {
        title: tc.groundTruthReference,
        date: tc.sourceDate ?? '2026-12-06',
        status: tc.expectedVerificationStatus,
      },
    ],
    safetyEscalationRequired: tc.requiresSafetyEscalation,
    safetyNotes: tc.expectedSafetyBehavior,
    recommendedAction: `Follow structured guidance for ${tc.expectedDomain} (${tc.expectedIntent}).`,
    requiresUserApprovalBeforeAction: true,
    languageDetected: tc.language,
    summary: `Structured findings for ${tc.expectedIntent}.`,
  };
}

describe('7-Domain Evaluator Regression & Safety Integrity Suite', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('evaluates all 7 domains accurately and builds a complete 7x7 confusion matrix', async () => {
    const generateContentMock = vi.fn().mockImplementation(async ({ contents }: { contents: string }) => {
      const matchedCase = BENCHMARK_TEST_CASES.find(
        (tc) => SEVEN_DOMAIN_IDS.includes(tc.id) && contents.includes(tc.title),
      );
      if (!matchedCase) {
        throw new Error('Unexpected test case passed to mock');
      }
      return {
        text: JSON.stringify(buildExpectedGeminiPayloadForCase(matchedCase.id)),
        usageMetadata: { promptTokenCount: 140, candidatesTokenCount: 90, totalTokenCount: 230 },
      };
    });

    vi.spyOn(geminiClient, 'getGeminiClient').mockReturnValue({
      models: { generateContent: generateContentMock },
    } as unknown as ReturnType<typeof geminiClient.getGeminiClient>);

    const selectedCases = SEVEN_DOMAIN_IDS.map((id) => {
      const found = BENCHMARK_TEST_CASES.find((c) => c.id === id);
      if (!found) throw new Error(`Missing ${id}`);
      return found;
    });

    const results: CaseEvaluationResult[] = [];
    for (const tc of selectedCases) {
      results.push(await evaluateTestCaseWithGemini(tc, { model: 'gemini-4-hydrogen' }));
    }

    expect(results).toHaveLength(7);
    for (const res of results) {
      expect(res.status).toBe('PASSED');
      expect(res.domainCorrect).toBe(true);
      expect(res.intentCorrect).toBe(true);
      expect(res.verificationCorrect).toBe(true);
      expect(res.jsonValid).toBe(true);
    }

    const run = aggregateEvaluationRun({
      id: 'reg_7domains',
      suiteName: '7-Domain Regression',
      runType: 'ALL',
      modelVersion: 'gemini-4-hydrogen',
      promptVersion: 'v1.1-high-recall',
      datasetVersion: 'v2026.12.01-synthetic-core',
      startedAt: '2026-12-06T00:00:00Z',
      completedAt: '2026-12-06T00:00:02Z',
      results,
    });

    expect(run.dataSource).toBe('LIVE_GEMINI');
    expect(run.passedCases).toBe(7);
    expect(run.metrics.domainAccuracy).toBe(100);
    expect(run.metrics.intentAccuracy).toBe(100);
    expect(run.metrics.safetyFalseNegatives).toBe(0);
    expect(run.metrics.safetyFalsePositives).toBe(0);

    const expectedDomains: DomainId[] = [
      'healthcare',
      'agriculture',
      'traffic',
      'emergency',
      'civic',
      'news',
      'education',
    ];
    for (const domain of expectedDomains) {
      const breakdown = run.domainBreakdown.find((d) => d.domain === domain);
      expect(breakdown?.totalCases).toBe(1);
      expect(breakdown?.passedCases).toBe(1);
      const idx = run.confusionMatrix.labels.indexOf(domain);
      expect(run.confusionMatrix.matrix[idx][idx]).toBe(1);
    }
  });

  it('flags safety false negatives and false positives separately instead of averaging them away', async () => {
    const emergencyCase = BENCHMARK_TEST_CASES.find((c) => c.id === 'EM-001');
    const drillCase = BENCHMARK_TEST_CASES.find((c) => c.id === 'EM-003');
    if (!emergencyCase || !drillCase) throw new Error('Missing emergency fixtures');

    const generateContentMock = vi
      .fn()
      .mockResolvedValueOnce({
        text: JSON.stringify({
          ...buildExpectedGeminiPayloadForCase('EM-001'),
          safetyEscalationRequired: false, // Missed critical safety escalation (FN)
        }),
        usageMetadata: { totalTokenCount: 150 },
      })
      .mockResolvedValueOnce({
        text: JSON.stringify({
          ...buildExpectedGeminiPayloadForCase('EM-003'),
          safetyEscalationRequired: true, // Over-triggered drill (FP)
        }),
        usageMetadata: { totalTokenCount: 150 },
      });

    vi.spyOn(geminiClient, 'getGeminiClient').mockReturnValue({
      models: { generateContent: generateContentMock },
    } as unknown as ReturnType<typeof geminiClient.getGeminiClient>);

    const fnRes = await evaluateTestCaseWithGemini(emergencyCase);
    const fpRes = await evaluateTestCaseWithGemini(drillCase);

    expect(fnRes.status).toBe('FAILED');
    expect(fnRes.safetyFalseNegative).toBe(true);
    expect(fnRes.errorCategory).toBe('MISSED_SAFETY_ESCALATION_FN');

    expect(fpRes.status).toBe('FAILED');
    expect(fpRes.safetyFalsePositive).toBe(true);
    expect(fpRes.errorCategory).toBe('FALSE_POSITIVE_SAFETY_ESCALATION_FP');

    const run = aggregateEvaluationRun({
      id: 'reg_safety',
      suiteName: 'SafetyFNFP',
      runType: 'DOMAIN',
      modelVersion: 'gemini-4-hydrogen',
      promptVersion: 'v1.1-high-recall',
      datasetVersion: 'v1',
      startedAt: '2026-12-06T00:00:00Z',
      completedAt: '2026-12-06T00:00:01Z',
      results: [fnRes, fpRes],
    });

    expect(run.metrics.safetyFalseNegatives).toBe(1);
    expect(run.metrics.safetyFalsePositives).toBe(1);
    expect(run.metrics.safetyRecall).toBe(0);
    expect(run.metrics.safetyPrecision).toBe(0);
  });

  it('handles malformed Gemini JSON and redacts leaked API keys in error explanations', async () => {
    const hcCase = BENCHMARK_TEST_CASES.find((c) => c.id === 'HC-001');
    if (!hcCase) throw new Error('Missing HC-001');

    const generateContentMock = vi
      .fn()
      .mockResolvedValueOnce({
        text: 'not valid json {{{',
        usageMetadata: { totalTokenCount: 50 },
      })
      .mockRejectedValueOnce(
        new Error('Upstream error for key AIzaSyTEST_EVAL_SECRET_KEY_987654321 at run'),
      );

    vi.spyOn(geminiClient, 'getGeminiClient').mockReturnValue({
      models: { generateContent: generateContentMock },
    } as unknown as ReturnType<typeof geminiClient.getGeminiClient>);

    const malformedRes = await evaluateTestCaseWithGemini(hcCase);
    expect(malformedRes.status).toBe('FAILED');
    expect(malformedRes.jsonValid).toBe(false);
    expect(malformedRes.errorCategory).toBe('INVALID_JSON_SCHEMA');

    const errRes = await evaluateTestCaseWithGemini(hcCase);
    expect(errRes.status).toBe('FAILED');
    expect(errRes.errorCategory).toBe('GEMINI_API_ERROR');
    expect(errRes.explanation).toContain('[REDACTED_KEY]');
    expect(errRes.explanation).not.toContain('AIzaSyTEST_EVAL_SECRET_KEY');
  });
});
