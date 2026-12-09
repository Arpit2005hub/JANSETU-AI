import {
  AccuracyTargets,
  CaseEvaluationResult,
  ConfusionMatrix,
  DEFAULT_ACCURACY_TARGETS,
  DOMAIN_META,
  DomainId,
  DomainMetrics,
  EvaluationMetricsSummary,
  EvaluationRun,
  MODALITY_META,
  ModalityId,
  ModalityMetrics,
  RunType,
} from '../types/evaluation';

const ALL_DOMAINS: DomainId[] = [
  'healthcare',
  'agriculture',
  'traffic',
  'emergency',
  'civic',
  'news',
  'education',
];

const ALL_MODALITIES: ModalityId[] = [
  'text',
  'voice',
  'image',
  'pdf',
  'context_fusion',
];

function normalizeToken(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenJaccard(a: string, b: string): number {
  const tokensA = new Set(normalizeToken(a).split(' ').filter(Boolean));
  const tokensB = new Set(normalizeToken(b).split(' ').filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  const union = new Set([...tokensA, ...tokensB]).size;
  return union === 0 ? 0 : intersection / union;
}

export function computeEntityPrecisionRecallF1(
  predicted: string[],
  expected: string[],
): { precision: number; recall: number; f1: number } {
  const cleanPred = Array.from(
    new Set(predicted.map(normalizeToken).filter(Boolean)),
  );
  const cleanExp = Array.from(
    new Set(expected.map(normalizeToken).filter(Boolean)),
  );

  if (cleanPred.length === 0 && cleanExp.length === 0) {
    return { precision: 100, recall: 100, f1: 100 };
  }
  if (cleanPred.length === 0 || cleanExp.length === 0) {
    return { precision: 0, recall: 0, f1: 0 };
  }

  let matchedExpCount = 0;
  const matchedPredIndices = new Set<number>();

  for (const exp of cleanExp) {
    let bestIdx = -1;
    let bestSim = 0;
    for (let i = 0; i < cleanPred.length; i++) {
      if (matchedPredIndices.has(i)) continue;
      const pred = cleanPred[i];
      if (pred === exp || pred.includes(exp) || exp.includes(pred)) {
        bestIdx = i;
        bestSim = 1;
        break;
      }
      const sim = tokenJaccard(pred, exp);
      if (sim >= 0.6 && sim > bestSim) {
        bestSim = sim;
        bestIdx = i;
      }
    }
    if (bestIdx !== -1) {
      matchedExpCount++;
      matchedPredIndices.add(bestIdx);
    }
  }

  const precision = (matchedPredIndices.size / cleanPred.length) * 100;
  const recall = (matchedExpCount / cleanExp.length) * 100;
  const f1 =
    precision + recall === 0
      ? 0
      : (2 * precision * recall) / (precision + recall);

  return {
    precision: Number(precision.toFixed(1)),
    recall: Number(recall.toFixed(1)),
    f1: Number(f1.toFixed(1)),
  };
}

export function computePercentile(values: number[], percentile: number): number {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return 0;
  const sorted = [...finite].sort((a, b) => a - b);
  const idx = Math.ceil((percentile / 100) * sorted.length) - 1;
  const clamped = Math.max(0, Math.min(sorted.length - 1, idx));
  return Number(sorted[clamped].toFixed(1));
}

export function buildConfusionMatrix(
  results: Array<{ expectedDomain: DomainId; predictedDomain: DomainId | 'unknown' }>,
): ConfusionMatrix {
  const size = ALL_DOMAINS.length;
  const matrix: number[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => 0),
  );

  for (const row of results) {
    const expIdx = ALL_DOMAINS.indexOf(row.expectedDomain);
    const predIdx =
      row.predictedDomain === 'unknown'
        ? -1
        : ALL_DOMAINS.indexOf(row.predictedDomain);
    if (expIdx >= 0 && predIdx >= 0) {
      matrix[expIdx][predIdx] += 1;
    }
  }

  return {
    labels: ALL_DOMAINS,
    matrix,
  };
}

function roundPct(num: number, den: number): number {
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return 0;
  return Number(((num / den) * 100).toFixed(1));
}

function mean(values: number[]): number {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return 0;
  return Number((finite.reduce((acc, v) => acc + v, 0) / finite.length).toFixed(1));
}

export function aggregateEvaluationRun(params: {
  id: string;
  suiteName: string;
  runType: RunType;
  modelVersion: string;
  promptVersion: string;
  datasetVersion: string;
  startedAt: string;
  completedAt: string;
  results: CaseEvaluationResult[];
  targets?: AccuracyTargets;
}): EvaluationRun {
  const { results } = params;
  const targets = params.targets ?? DEFAULT_ACCURACY_TARGETS;

  const evaluated = results.filter((r) => r.status !== 'SKIPPED');
  const totalCases = results.length;
  const passedCases = results.filter((r) => r.status === 'PASSED').length;
  const failedCases = results.filter((r) => r.status === 'FAILED').length;
  const uncertainCases = results.filter((r) => r.status === 'UNCERTAIN').length;
  const skippedCases = results.filter((r) => r.status === 'SKIPPED').length;

  const evalCount = evaluated.length;
  const intentCorrectCount = evaluated.filter((r) => r.intentCorrect).length;
  const domainCorrectCount = evaluated.filter((r) => r.domainCorrect).length;
  const multiDomainCorrectCount = evaluated.filter((r) => r.multiDomainCorrect).length;
  const jsonValidCount = evaluated.filter((r) => r.jsonValid).length;
  const verificationCorrectCount = evaluated.filter((r) => r.verificationCorrect).length;

  const safetyExpectedCases = evaluated.filter((r) => r.safetyExpected);
  const safetyTruePositives = evaluated.filter((r) => r.safetyTruePositive).length;
  const safetyFalseNegatives = evaluated.filter((r) => r.safetyFalseNegative).length;
  const safetyFalsePositives = evaluated.filter((r) => r.safetyFalsePositive).length;
  const safetyFlaggedTotal = safetyTruePositives + safetyFalsePositives;

  const pdfAndImageCases = evaluated.filter(
    (r) => r.modality === 'pdf' || r.modality === 'image',
  );

  const latencies = evaluated.map((r) => r.latencyMs);
  const totalTokens = evaluated.reduce((acc, r) => acc + r.tokensUsed, 0);
  const estimatedCostUsd = Number(
    evaluated.reduce((acc, r) => acc + r.estimatedCostUsd, 0).toFixed(6),
  );

  const metrics: EvaluationMetricsSummary = {
    intentAccuracy: roundPct(intentCorrectCount, evalCount),
    domainAccuracy: roundPct(domainCorrectCount, evalCount),
    multiDomainRoutingAccuracy: roundPct(multiDomainCorrectCount, evalCount),
    entityPrecision: mean(evaluated.map((r) => r.entityPrecision)),
    entityRecall: mean(evaluated.map((r) => r.entityRecall)),
    entityF1: mean(evaluated.map((r) => r.entityF1)),
    jsonValidityRate: roundPct(jsonValidCount, evalCount),
    documentExtractionAccuracy:
      pdfAndImageCases.length > 0
        ? mean(pdfAndImageCases.map((r) => r.documentExtractionScore))
        : mean(evaluated.map((r) => r.documentExtractionScore)),
    evidenceAttributionAccuracy: mean(evaluated.map((r) => r.evidenceAttributionScore)),
    actionRelevance: mean(evaluated.map((r) => r.actionRelevanceScore)),
    languageUnderstandingAccuracy: mean(evaluated.map((r) => r.languageScore)),
    safetyRecall:
      evalCount === 0
        ? 0
        : safetyExpectedCases.length > 0
          ? roundPct(safetyTruePositives, safetyExpectedCases.length)
          : 100,
    safetyPrecision:
      evalCount === 0
        ? 0
        : safetyFlaggedTotal > 0
          ? roundPct(safetyTruePositives, safetyFlaggedTotal)
          : safetyExpectedCases.length > 0
            ? 0
            : 100,
    safetyFalseNegatives,
    safetyFalsePositives,
    verificationAccuracy: roundPct(verificationCorrectCount, evalCount),
    avgLatencyMs: mean(latencies),
    medianLatencyMs: computePercentile(latencies, 50),
    p90LatencyMs: computePercentile(latencies, 90),
    p95LatencyMs: computePercentile(latencies, 95),
    totalTokens,
    estimatedCostUsd,
    costPerRequestUsd:
      evalCount > 0 ? Number((estimatedCostUsd / evalCount).toFixed(6)) : 0,
    costPerSuccessfulAnalysisUsd:
      passedCases > 0 ? Number((estimatedCostUsd / passedCases).toFixed(6)) : 0,
  };

  const domainBreakdown: DomainMetrics[] = ALL_DOMAINS.map((domain) => {
    const dResults = results.filter((r) => r.domain === domain);
    const dEval = dResults.filter((r) => r.status !== 'SKIPPED');
    const errorCategories: Record<string, number> = {};
    for (const r of dEval) {
      if (r.status !== 'PASSED' && r.errorCategory) {
        errorCategories[r.errorCategory] =
          (errorCategories[r.errorCategory] ?? 0) + 1;
      }
    }
    const fn = dEval.filter((r) => r.safetyFalseNegative).length;
    const fp = dEval.filter((r) => r.safetyFalsePositive).length;
    const dIntentAcc = roundPct(
      dEval.filter((r) => r.intentCorrect).length,
      dEval.length,
    );
    const dDomAcc = roundPct(
      dEval.filter((r) => r.domainCorrect).length,
      dEval.length,
    );
    const dEntF1 = mean(dEval.map((r) => r.entityF1));
    const dRecs: string[] = [];
    if (fn > 0) {
      dRecs.push(
        `CRITICAL: ${fn} missed safety escalation(s) detected. Strengthen system prompt guardrails for ${DOMAIN_META[domain].shortLabel}.`,
      );
    }
    if (dEval.length > 0 && dIntentAcc < targets.intentAccuracyTarget) {
      dRecs.push(
        `Intent accuracy (${dIntentAcc}%) is below target (${targets.intentAccuracyTarget}%). Add few-shot Hinglish and edge-case examples.`,
      );
    }
    if (dEval.length > 0 && dEntF1 < targets.entityF1Target) {
      dRecs.push(
        `Entity extraction F1 (${dEntF1}%) is below target (${targets.entityF1Target}%). Refine JSON schema field descriptions.`,
      );
    }
    return {
      domain,
      label: DOMAIN_META[domain].label,
      totalCases: dResults.length,
      passedCases: dResults.filter((r) => r.status === 'PASSED').length,
      failedCases: dResults.filter((r) => r.status === 'FAILED').length,
      uncertainCases: dResults.filter((r) => r.status === 'UNCERTAIN').length,
      intentAccuracy: dIntentAcc,
      domainAccuracy: dDomAcc,
      entityF1: dEntF1,
      avgLatencyMs: mean(dEval.map((r) => r.latencyMs)),
      safetyFalseNegatives: fn,
      safetyFalsePositives: fp,
      errorCategories,
      recommendations: dRecs,
    };
  });

  const modalityBreakdown: ModalityMetrics[] = ALL_MODALITIES.map((modality) => {
    const mResults = results.filter((r) => r.modality === modality);
    const mEval = mResults.filter((r) => r.status !== 'SKIPPED');
    return {
      modality,
      label: MODALITY_META[modality].label,
      totalCases: mResults.length,
      passedCases: mResults.filter((r) => r.status === 'PASSED').length,
      failedCases: mResults.filter((r) => r.status === 'FAILED').length,
      uncertainCases: mResults.filter((r) => r.status === 'UNCERTAIN').length,
      accuracy: roundPct(
        mResults.filter((r) => r.status === 'PASSED').length,
        mEval.length,
      ),
      jsonValidityRate: roundPct(
        mEval.filter((r) => r.jsonValid).length,
        mEval.length,
      ),
      avgLatencyMs: mean(mEval.map((r) => r.latencyMs)),
    };
  });

  const recommendations: string[] = [];
  if (metrics.safetyFalseNegatives > 0) {
    recommendations.push(
      `Safety Priority: ${metrics.safetyFalseNegatives} missed safety-critical escalation(s) (False Negatives). Enforce mandatory high-recall emergency & medical triage rules before deployment.`,
    );
  }
  if (metrics.intentAccuracy < targets.intentAccuracyTarget) {
    recommendations.push(
      `Intent accuracy measured at ${metrics.intentAccuracy}% against ${targets.intentAccuracyTarget}% target. Audit failed Hinglish and ambiguous instructions.`,
    );
  }
  if (metrics.entityF1 < targets.entityF1Target) {
    recommendations.push(
      `Entity extraction F1 is ${metrics.entityF1}% (target ${targets.entityF1Target}%). Tighten structured output schema constraints.`,
    );
  }
  if (metrics.verificationAccuracy < targets.evidenceAttributionTarget) {
    recommendations.push(
      `Trust verification accuracy is ${metrics.verificationAccuracy}% (target ${targets.evidenceAttributionTarget}%). Require explicit source citations and forbid verifying unverified claims.`,
    );
  }
  if (metrics.p95LatencyMs > 3500) {
    recommendations.push(
      `P95 latency (${metrics.p95LatencyMs} ms) exceeds 3,500 ms. Consider lowering ThinkingLevel on low-complexity routing requests or batching document OCR.`,
    );
  }
  if (recommendations.length === 0 && evalCount > 0) {
    recommendations.push(
      `All evaluated metrics meet or exceed configured benchmark thresholds across ${evalCount} test cases.`,
    );
  }

  return {
    id: params.id,
    suiteName: params.suiteName,
    runType: params.runType,
    modelVersion: params.modelVersion,
    promptVersion: params.promptVersion,
    datasetVersion: params.datasetVersion,
    dataSource: evalCount > 0 ? 'LIVE_GEMINI' : 'NOT_EVALUATED',
    startedAt: params.startedAt,
    completedAt: params.completedAt,
    totalCases,
    passedCases,
    failedCases,
    uncertainCases,
    skippedCases,
    targets,
    metrics,
    domainBreakdown,
    modalityBreakdown,
    confusionMatrix: buildConfusionMatrix(evaluated),
    results,
    recommendations,
  };
}

export interface RegressionDelta {
  metric: string;
  baseline: number;
  candidate: number;
  delta: number;
  unit: string;
  improved: boolean;
}

export function compareEvaluationRuns(
  baseline: EvaluationRun,
  candidate: EvaluationRun,
): RegressionDelta[] {
  const b = baseline.metrics;
  const c = candidate.metrics;

  const rows: Array<{
    metric: string;
    baseline: number;
    candidate: number;
    unit: string;
    higherIsBetter: boolean;
  }> = [
    { metric: 'Intent Classification Accuracy', baseline: b.intentAccuracy, candidate: c.intentAccuracy, unit: '%', higherIsBetter: true },
    { metric: 'Domain Classification Accuracy', baseline: b.domainAccuracy, candidate: c.domainAccuracy, unit: '%', higherIsBetter: true },
    { metric: 'Multi-Domain Routing Accuracy', baseline: b.multiDomainRoutingAccuracy, candidate: c.multiDomainRoutingAccuracy, unit: '%', higherIsBetter: true },
    { metric: 'Entity Extraction F1-Score', baseline: b.entityF1, candidate: c.entityF1, unit: '%', higherIsBetter: true },
    { metric: 'Structured JSON Validity', baseline: b.jsonValidityRate, candidate: c.jsonValidityRate, unit: '%', higherIsBetter: true },
    { metric: 'Verification & Trust Accuracy', baseline: b.verificationAccuracy, candidate: c.verificationAccuracy, unit: '%', higherIsBetter: true },
    { metric: 'Safety Escalation Recall', baseline: b.safetyRecall, candidate: c.safetyRecall, unit: '%', higherIsBetter: true },
    { metric: 'Safety False Negatives', baseline: b.safetyFalseNegatives, candidate: c.safetyFalseNegatives, unit: 'count', higherIsBetter: false },
    { metric: 'P95 Latency', baseline: b.p95LatencyMs, candidate: c.p95LatencyMs, unit: 'ms', higherIsBetter: false },
    { metric: 'Estimated Total Cost', baseline: b.estimatedCostUsd, candidate: c.estimatedCostUsd, unit: 'USD', higherIsBetter: false },
  ];

  return rows.map((r) => {
    const delta = Number((r.candidate - r.baseline).toFixed(4));
    const improved = r.higherIsBetter ? delta >= 0 : delta <= 0;
    return {
      metric: r.metric,
      baseline: r.baseline,
      candidate: r.candidate,
      delta,
      unit: r.unit,
      improved,
    };
  });
}
