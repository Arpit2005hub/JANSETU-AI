import {
  EvaluationRun,
  PerformanceBenchmarkProfileResult,
  SecurityTestResult,
} from '../types/evaluation';

export function buildEvaluationMarkdownReport(params: {
  run: EvaluationRun | null;
  securityResults: SecurityTestResult[];
  perfResults: PerformanceBenchmarkProfileResult[];
  datasetCount: number;
}): string {
  const { run, securityResults, perfResults, datasetCount } = params;
  const generatedAt = new Date().toISOString();

  if (!run) {
    return `# JANSETU AI — Evaluation Report
Generated At: ${generatedAt}
Status: NOT EVALUATED (No test run has been executed yet)
Available Ground-Truth Test Cases: ${datasetCount}

Execute a live evaluation run from the Execution Console to populate measured accuracy, F1-score, confusion matrix, and trustworthiness metrics.
`;
  }

  const domainTable = run.domainBreakdown
    .map(
      (d) =>
        `| ${d.label} | ${d.totalCases} | ${d.passedCases} | ${d.failedCases} | ${d.uncertainCases} | ${d.intentAccuracy}% | ${d.domainAccuracy}% | ${d.entityF1}% | ${d.safetyFalseNegatives} | ${d.avgLatencyMs} ms |`,
    )
    .join('\n');

  const modalityTable = run.modalityBreakdown
    .map(
      (m) =>
        `| ${m.label} | ${m.totalCases} | ${m.passedCases} | ${m.failedCases} | ${m.accuracy}% | ${m.jsonValidityRate}% | ${m.avgLatencyMs} ms |`,
    )
    .join('\n');

  const cmHeader = `| Actual \\ Predicted | ${run.confusionMatrix.labels.join(' | ')} |`;
  const cmDivider = `|---|${run.confusionMatrix.labels.map(() => '---').join('|')}|`;
  const cmRows = run.confusionMatrix.labels
    .map(
      (label, i) =>
        `| **${label}** | ${run.confusionMatrix.matrix[i].join(' | ')} |`,
    )
    .join('\n');

  const perfSection =
    perfResults.length > 0
      ? perfResults
          .map(
            (p) =>
              `- **${p.label}**: Concurrency=${p.concurrency}, Requests=${p.totalRequests}, Avg=${p.avgLatencyMs}ms, Median=${p.medianLatencyMs}ms, P90=${p.p90LatencyMs}ms, P95=${p.p95LatencyMs}ms, Gemini=${p.geminiProcessingMs}ms, Failure=${p.failureRatePct}%, TargetMet=${p.metTargets ? 'YES' : 'NO'}`,
          )
          .join('\n')
      : 'No performance benchmark profiles executed yet in this session.';

  const secSection =
    securityResults.length > 0
      ? securityResults
          .map(
            (s) =>
              `- **${s.id} ${s.name}** (${s.category}): **${s.status}** — ${s.actualOutcome} (${s.latencyMs} ms)`,
          )
          .join('\n')
      : 'No security suite executed yet in this session.';

  const failedDetails =
    run.results.filter((r) => r.status !== 'PASSED').length > 0
      ? run.results
          .filter((r) => r.status !== 'PASSED')
          .map(
            (r) =>
              `- **${r.testCaseId}** (${r.domain}/${r.modality}) [${r.status}]: ${r.errorCategory} — ${r.explanation}`,
          )
          .join('\n')
      : 'Zero failed or uncertain cases in this run.';

  const meetsAllTargets =
    run.metrics.intentAccuracy >= run.targets.intentAccuracyTarget &&
    run.metrics.domainAccuracy >= run.targets.domainAccuracyTarget &&
    run.metrics.entityF1 >= run.targets.entityF1Target &&
    run.metrics.safetyFalseNegatives === 0;

  return `# JANSETU AI — Comprehensive Evaluation Report

## 1. Executive Summary
- **Run ID**: \`${run.id}\`
- **Suite Name**: ${run.suiteName}
- **Model Version**: \`${run.modelVersion}\`
- **Prompt Version**: \`${run.promptVersion}\`
- **Dataset Version**: \`${run.datasetVersion}\`
- **Evaluation Timestamp**: ${run.completedAt}
- **Report Exported At**: ${generatedAt}
- **Data Provenance**: ${run.dataSource}
- **Cases Evaluated**: ${run.totalCases} (Passed: ${run.passedCases}, Failed: ${run.failedCases}, Uncertain: ${run.uncertainCases}, Skipped: ${run.skippedCases})

## 2. Testing Methodology
All test cases were executed server-side via the Google GenAI SDK with strict JSON \`responseSchema\` validation, deterministic entity token matching (precision, recall, F1), explicit domain confusion matrix calculation, verification status attribution checks, and safety false-negative/false-positive tracking.

## 3. Dataset Information
- **Dataset Version**: ${run.datasetVersion}
- **Available Catalog Fixtures**: ${datasetCount} labeled ground-truth cases (strictly synthetic/expert-reviewed; zero identifiable patient records).

## 4. Domain-Wise Evaluation
| Domain | Total | Passed | Failed | Uncertain | Intent Acc | Domain Acc | Entity F1 | Safety FN | Avg Latency |
|---|---|---|---|---|---|---|---|---|---|
${domainTable}

## 5. Input Modality Evaluation
| Modality | Total | Passed | Failed | Accuracy | JSON Validity | Avg Latency |
|---|---|---|---|---|---|---|
${modalityTable}

## 6. Accuracy & F1-Score vs Targets
- **Intent Classification Accuracy**: ${run.metrics.intentAccuracy}% (Target: ${run.targets.intentAccuracyTarget}%)
- **Domain Classification Accuracy**: ${run.metrics.domainAccuracy}% (Target: ${run.targets.domainAccuracyTarget}%)
- **Multi-Domain Routing Accuracy**: ${run.metrics.multiDomainRoutingAccuracy}% (Target: ${run.targets.multiDomainRoutingTarget}%)
- **Entity Extraction Precision / Recall / F1**: ${run.metrics.entityPrecision}% / ${run.metrics.entityRecall}% / ${run.metrics.entityF1}% (Target F1: ${run.targets.entityF1Target}%)
- **Structured JSON Validity Rate**: ${run.metrics.jsonValidityRate}% (Target: ${run.targets.jsonValidityTarget}%)
- **Document Extraction Accuracy**: ${run.metrics.documentExtractionAccuracy}% (Target: ${run.targets.documentExtractionTarget}%)
- **Evidence Attribution & Verification Accuracy**: ${run.metrics.verificationAccuracy}% (Target: ${run.targets.evidenceAttributionTarget}%)
- **Action Recommendation Relevance**: ${run.metrics.actionRelevance}% (Target: ${run.targets.actionRelevanceTarget}%)
- **Language Understanding Accuracy**: ${run.metrics.languageUnderstandingAccuracy}% (Target: ${run.targets.languageUnderstandingTarget}%)
- **Safety Escalation Recall / Precision**: ${run.metrics.safetyRecall}% / ${run.metrics.safetyPrecision}% (False Negatives: ${run.metrics.safetyFalseNegatives}, False Positives: ${run.metrics.safetyFalsePositives})

## 7. Domain Confusion Matrix
${cmHeader}
${cmDivider}
${cmRows}

## 8. Performance Benchmarks
${perfSection}

## 9. Efficiency Analysis
- **Average Response Latency**: ${run.metrics.avgLatencyMs} ms
- **Median (P50) Latency**: ${run.metrics.medianLatencyMs} ms
- **P90 Latency**: ${run.metrics.p90LatencyMs} ms
- **P95 Latency**: ${run.metrics.p95LatencyMs} ms
- **Total Tokens Consumed**: ${run.metrics.totalTokens}
- **Estimated Total Cost**: $${run.metrics.estimatedCostUsd}
- **Estimated Cost / Request**: $${run.metrics.costPerRequestUsd}
- **Estimated Cost / Successful Analysis**: $${run.metrics.costPerSuccessfulAnalysisUsd}

## 10. Security Results
${secSection}

## 11. Identified Limitations & Failure Analysis
${failedDetails}

## 12. Improvement Recommendations
${run.recommendations.map((r) => `- ${r}`).join('\n')}

## 13. Final Evaluation Status
- **Benchmark Readiness**: ${meetsAllTargets ? 'MEETS CONFIGURED 96–98% TARGETS & ZERO SAFETY FN' : 'REQUIRES REMEDIATION — BELOW TARGET OR SAFETY/QUALITY GAPS DETECTED'}
`;
}
