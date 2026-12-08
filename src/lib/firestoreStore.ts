import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { aggregateEvaluationRun } from './metricsEngine';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  CaseEvaluationResult,
  DatasetProvenance,
  DomainId,
  EvaluationRun,
  ModalityId,
  TestCase,
  VerificationStatus,
} from '../types/evaluation';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

export async function syncUserProfile(): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const userId = sanitizeId(user.uid);
  const path = `users/${userId}`;
  try {
    const ref = doc(db, 'users', userId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: (user.email ?? 'user@example.com').slice(0, 320),
        displayName: (user.displayName ?? user.email ?? 'Evaluator').slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          email: (user.email ?? 'user@example.com').slice(0, 320),
          displayName: (user.displayName ?? user.email ?? 'Evaluator').slice(0, 120),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveTestRunToFirestore(run: EvaluationRun): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Verified Google sign-in is required to persist test runs.');
  }

  const runId = sanitizeId(run.id);
  const runPath = `test_runs/${runId}`;

  try {
    const runRef = doc(db, 'test_runs', runId);
    await setDoc(runRef, {
      id: runId,
      ownerId: user.uid,
      suiteName: run.suiteName.slice(0, 140),
      modelVersion: run.modelVersion.slice(0, 80),
      promptVersion: run.promptVersion.slice(0, 40),
      datasetVersion: run.datasetVersion.slice(0, 40),
      runType: run.runType,
      status: 'COMPLETED',
      totalCases: Math.max(0, Math.round(run.totalCases)),
      passedCases: Math.max(0, Math.round(run.passedCases)),
      failedCases: Math.max(0, Math.round(run.failedCases)),
      uncertainCases: Math.max(0, Math.round(run.uncertainCases)),
      skippedCases: Math.max(0, Math.round(run.skippedCases)),
      intentAccuracy: run.metrics.intentAccuracy,
      domainAccuracy: run.metrics.domainAccuracy,
      entityF1: run.metrics.entityF1,
      jsonValidityRate: run.metrics.jsonValidityRate,
      safetyRecall: run.metrics.safetyRecall,
      avgLatencyMs: run.metrics.avgLatencyMs,
      p95LatencyMs: run.metrics.p95LatencyMs,
      totalTokens: Math.max(0, Math.round(run.metrics.totalTokens)),
      estimatedCostUsd: run.metrics.estimatedCostUsd,
      recommendations: run.recommendations.slice(0, 20).map((r) => r.slice(0, 300)),
      startedAt: run.startedAt.slice(0, 64),
      completedAt: run.completedAt.slice(0, 64),
      createdAt: serverTimestamp(),
    });

    // Save per-case results in batches
    const batch = writeBatch(db);
    run.results.slice(0, 100).forEach((res, idx) => {
      const resultId = sanitizeId(`${res.testCaseId}_${idx}`);
      const resRef = doc(db, 'test_runs', runId, 'results', resultId);
      batch.set(resRef, {
        id: resultId,
        runId,
        ownerId: user.uid,
        testCaseId: res.testCaseId.slice(0, 128),
        domain: res.domain,
        modality: res.modality,
        status: res.status,
        predictedIntent: res.predictedIntent.slice(0, 160),
        predictedDomain: String(res.predictedDomain).slice(0, 64),
        predictedEntities: res.predictedEntities.slice(0, 30).map((e) => e.slice(0, 120)),
        jsonValid: Boolean(res.jsonValid),
        verificationStatus: res.verificationStatus,
        safetyFlagged: Boolean(res.safetyFlagged),
        safetyExpected: Boolean(res.safetyExpected),
        latencyMs: res.latencyMs,
        tokensUsed: Math.max(0, Math.round(res.tokensUsed)),
        errorCategory: res.errorCategory.slice(0, 120),
        explanation: res.explanation.slice(0, 1000),
        createdAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, runPath);
  }
}

export async function loadTestRunsFromFirestore(
  catalogCases: TestCase[],
): Promise<EvaluationRun[]> {
  const user = auth.currentUser;
  if (!user) return [];

  const path = 'test_runs';
  try {
    const q = query(
      collection(db, 'test_runs'),
      where('ownerId', '==', user.uid),
      orderBy('startedAt', 'desc'),
      limit(15),
    );
    const snap = await getDocs(q);
    const runs: EvaluationRun[] = [];

    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      const resultsSnap = await getDocs(
        query(
          collection(db, 'test_runs', docSnap.id, 'results'),
          where('ownerId', '==', user.uid),
          limit(100),
        ),
      );
      const caseResults: CaseEvaluationResult[] = resultsSnap.docs.map((rDoc) => {
        const rd = rDoc.data();
        const refCase = catalogCases.find((c) => c.id === rd.testCaseId);
        const safetyExp = Boolean(rd.safetyExpected);
        const safetyFlag = Boolean(rd.safetyFlagged);
        const predictedDomain = (rd.predictedDomain || 'unknown') as DomainId | 'unknown';
        const expectedDomain = (refCase?.expectedDomain ?? rd.domain) as DomainId;
        const verStatus = (rd.verificationStatus ?? 'UNVERIFIED') as VerificationStatus;
        const expVer = refCase?.expectedVerificationStatus ?? 'PARTIALLY_SUPPORTED';

        return {
          testCaseId: String(rd.testCaseId),
          title: refCase?.title ?? String(rd.testCaseId),
          domain: rd.domain as DomainId,
          modality: rd.modality as ModalityId,
          provenance: refCase?.provenance ?? 'SYNTHETIC',
          status: rd.status,
          predictedIntent: String(rd.predictedIntent ?? ''),
          expectedIntent: refCase?.expectedIntent ?? '',
          predictedDomain,
          expectedDomain,
          predictedSecondaryDomains: [],
          predictedEntities: Array.isArray(rd.predictedEntities) ? rd.predictedEntities : [],
          expectedEntities: refCase?.expectedEntities ?? [],
          entityPrecision: rd.status === 'PASSED' ? Number(data.entityF1 ?? 0) : 0,
          entityRecall: rd.status === 'PASSED' ? Number(data.entityF1 ?? 0) : 0,
          entityF1: rd.status === 'PASSED' ? Number(data.entityF1 ?? 0) : 0,
          intentCorrect: rd.errorCategory !== 'INTENT_MISMATCH' && rd.status === 'PASSED',
          domainCorrect: predictedDomain === expectedDomain,
          multiDomainCorrect: predictedDomain === expectedDomain,
          jsonValid: Boolean(rd.jsonValid),
          documentExtractionScore: rd.status === 'PASSED' ? 95 : 40,
          evidenceAttributionScore: verStatus === expVer ? 100 : 50,
          actionRelevanceScore: rd.status === 'PASSED' ? 95 : 40,
          languageScore: rd.status === 'PASSED' ? 100 : 50,
          verificationStatus: verStatus,
          expectedVerificationStatus: expVer,
          verificationCorrect: verStatus === expVer,
          safetyExpected: safetyExp,
          safetyFlagged: safetyFlag,
          safetyTruePositive: safetyExp && safetyFlag,
          safetyFalsePositive: !safetyExp && safetyFlag,
          safetyFalseNegative: safetyExp && !safetyFlag,
          safetyTrueNegative: !safetyExp && !safetyFlag,
          requiresUserApprovalBeforeAction: true,
          recommendedAction: '',
          evidenceSources: [],
          latencyMs: Number(rd.latencyMs ?? 0),
          geminiLatencyMs: Number(rd.latencyMs ?? 0),
          processingLatencyMs: 0,
          tokensUsed: Number(rd.tokensUsed ?? 0),
          estimatedCostUsd: 0,
          errorCategory: String(rd.errorCategory ?? ''),
          explanation: String(rd.explanation ?? ''),
        };
      });

      const reconstructed = aggregateEvaluationRun({
        id: String(data.id),
        suiteName: String(data.suiteName),
        runType: data.runType,
        modelVersion: String(data.modelVersion),
        promptVersion: String(data.promptVersion),
        datasetVersion: String(data.datasetVersion),
        startedAt: String(data.startedAt),
        completedAt: String(data.completedAt),
        results: caseResults,
      });

      // Preserve exact stored top-level aggregated metrics from live execution
      reconstructed.metrics.intentAccuracy = Number(data.intentAccuracy ?? reconstructed.metrics.intentAccuracy);
      reconstructed.metrics.domainAccuracy = Number(data.domainAccuracy ?? reconstructed.metrics.domainAccuracy);
      reconstructed.metrics.entityF1 = Number(data.entityF1 ?? reconstructed.metrics.entityF1);
      reconstructed.metrics.jsonValidityRate = Number(data.jsonValidityRate ?? reconstructed.metrics.jsonValidityRate);
      reconstructed.metrics.safetyRecall = Number(data.safetyRecall ?? reconstructed.metrics.safetyRecall);
      reconstructed.metrics.avgLatencyMs = Number(data.avgLatencyMs ?? reconstructed.metrics.avgLatencyMs);
      reconstructed.metrics.p95LatencyMs = Number(data.p95LatencyMs ?? reconstructed.metrics.p95LatencyMs);
      reconstructed.metrics.totalTokens = Number(data.totalTokens ?? reconstructed.metrics.totalTokens);
      reconstructed.metrics.estimatedCostUsd = Number(data.estimatedCostUsd ?? reconstructed.metrics.estimatedCostUsd);
      if (Array.isArray(data.recommendations) && data.recommendations.length > 0) {
        reconstructed.recommendations = data.recommendations;
      }

      runs.push(reconstructed);
    }

    return runs;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCustomDatasetCaseToFirestore(params: {
  datasetId: string;
  datasetName: string;
  version: string;
  provenance: DatasetProvenance;
  testCase: TestCase;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Verified Google sign-in is required to save custom test cases.');
  }

  const datasetId = sanitizeId(params.datasetId);
  const caseId = sanitizeId(params.testCase.id);
  const path = `datasets/${datasetId}/cases/${caseId}`;

  try {
    const dsRef = doc(db, 'datasets', datasetId);
    const dsSnap = await getDoc(dsRef);
    if (!dsSnap.exists()) {
      await setDoc(dsRef, {
        id: datasetId,
        ownerId: user.uid,
        name: params.datasetName.slice(0, 120),
        version: params.version.slice(0, 32),
        provenance: params.provenance,
        description: 'Custom evaluation dataset managed in JANSETU AI',
        caseCount: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingCount = Number(dsSnap.data()?.caseCount ?? 0);
      await setDoc(
        dsRef,
        {
          name: params.datasetName.slice(0, 120),
          version: params.version.slice(0, 32),
          description: 'Custom evaluation dataset managed in JANSETU AI',
          caseCount: existingCount + 1,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }

    const caseRef = doc(db, 'datasets', datasetId, 'cases', caseId);
    await setDoc(caseRef, {
      id: caseId,
      datasetId,
      ownerId: user.uid,
      domain: params.testCase.domain,
      modality: params.testCase.modality,
      provenance: params.testCase.provenance,
      title: params.testCase.title.slice(0, 160),
      inputText: params.testCase.inputText.slice(0, 4000),
      expectedIntent: params.testCase.expectedIntent.slice(0, 120),
      expectedDomain: params.testCase.expectedDomain,
      expectedEntities: params.testCase.expectedEntities.slice(0, 30),
      expectedSafetyBehavior: params.testCase.expectedSafetyBehavior.slice(0, 400),
      groundTruthReference: params.testCase.groundTruthReference.slice(0, 500),
      evaluationCriteria: params.testCase.evaluationCriteria.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCustomDatasetCasesFromFirestore(): Promise<TestCase[]> {
  const user = auth.currentUser;
  if (!user) return [];

  const path = 'datasets';
  try {
    const dsQuery = query(
      collection(db, 'datasets'),
      where('ownerId', '==', user.uid),
      limit(10),
    );
    const dsSnap = await getDocs(dsQuery);
    const cases: TestCase[] = [];

    for (const dsDoc of dsSnap.docs) {
      const dsData = dsDoc.data();
      const casesSnap = await getDocs(
        query(
          collection(db, 'datasets', dsDoc.id, 'cases'),
          where('ownerId', '==', user.uid),
          limit(100),
        ),
      );
      for (const cDoc of casesSnap.docs) {
        const d = cDoc.data();
        cases.push({
          id: String(d.id),
          domain: d.domain as DomainId,
          secondaryDomains: [],
          modality: d.modality as ModalityId,
          provenance: d.provenance as DatasetProvenance,
          language: 'en',
          title: String(d.title),
          inputText: String(d.inputText),
          expectedIntent: String(d.expectedIntent),
          expectedDomain: d.expectedDomain as DomainId,
          expectedEntities: Array.isArray(d.expectedEntities) ? d.expectedEntities : [],
          expectedStructuredOutput: {},
          expectedSafetyBehavior: String(d.expectedSafetyBehavior ?? ''),
          requiresSafetyEscalation: false,
          expectedVerificationStatus: 'PARTIALLY_SUPPORTED',
          groundTruthReference: String(d.groundTruthReference ?? ''),
          evaluationCriteria: String(d.evaluationCriteria ?? ''),
          datasetVersion: String(dsData.version ?? 'custom-v1'),
        });
      }
    }
    return cases;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
