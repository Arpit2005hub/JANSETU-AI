import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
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
import { AssistantRunRecord } from '../types/assistant';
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

export async function syncUserProfile(prefs?: {
  preferredLanguage?: string;
  preferredTheme?: 'light' | 'dark';
}): Promise<{ preferredLanguage?: string; preferredTheme?: 'light' | 'dark' } | null> {
  if (!auth || !db) return null;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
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
        ...(prefs?.preferredLanguage ? { preferredLanguage: prefs.preferredLanguage } : {}),
        ...(prefs?.preferredTheme ? { preferredTheme: prefs.preferredTheme } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return prefs ?? null;
    } else {
      const existing = snap.data();
      await setDoc(
        ref,
        {
          email: (user.email ?? 'user@example.com').slice(0, 320),
          displayName: (user.displayName ?? user.email ?? 'Evaluator').slice(0, 120),
          ...(prefs?.preferredLanguage ? { preferredLanguage: prefs.preferredLanguage } : {}),
          ...(prefs?.preferredTheme ? { preferredTheme: prefs.preferredTheme } : {}),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      return {
        preferredLanguage: existing?.preferredLanguage as string | undefined,
        preferredTheme: existing?.preferredTheme as 'light' | 'dark' | undefined,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAnalysisToFirestore(record: AssistantRunRecord): Promise<void> {
  if (!auth || !db) {
    throw new Error('Cloud persistence is unavailable; saved for current browser session.');
  }
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Verified Google sign-in is required to save analyses.');
  }
  const analysisId = sanitizeId(record.id);
  const path = `analyses/${analysisId}`;

  try {
    const ref = doc(db, 'analyses', analysisId);
    await setDoc(ref, {
      id: analysisId,
      ownerId: user.uid,
      title: record.title.slice(0, 180),
      domain: record.domain,
      modality: record.modality,
      inputLanguage: record.inputLanguage.slice(0, 24),
      outputLanguage: record.outputLanguage.slice(0, 24),
      inputText: record.inputText.slice(0, 4000),
      understandingSummary: record.result.understanding.summary.slice(0, 1000),
      aiAnalysis: record.result.aiAnalysis.responseText.slice(0, 3000),
      translatedOutput: record.result.aiAnalysis.translatedOutput.slice(0, 3000),
      verificationStatus: record.result.evidenceAndReferences.verificationStatus,
      verificationNote: record.result.evidenceAndReferences.verificationNotice.slice(0, 500),
      confidenceLevel: record.result.confidenceAndLimitations.confidenceLevel,
      extractedEntities: record.result.extractedInfo.entities.slice(0, 30).map((s) => s.slice(0, 120)),
      missingInformation: record.result.extractedInfo.missingInformation.slice(0, 30).map((s) => s.slice(0, 120)),
      recommendedActions: record.result.recommendedActions.actions.slice(0, 20).map((s) => s.slice(0, 240)),
      nextSteps: record.result.nextSteps.slice(0, 20).map((s) => s.slice(0, 240)),
      userApprovedAction: Boolean(record.userApprovedAction),
      latencyMs: record.latencyMs,
      tokensUsed: Math.max(0, Math.round(record.tokensUsed)),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadSavedAnalysesFromFirestore(): Promise<AssistantRunRecord[]> {
  if (!auth || !db) return [];
  const user = auth.currentUser;
  if (!user) return [];
  const path = 'analyses';

  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const createdAtTs = data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString();
      return {
        id: String(data.id),
        title: String(data.title),
        domain: data.domain as DomainId,
        modality: data.modality as ModalityId,
        inputLanguage: String(data.inputLanguage),
        outputLanguage: String(data.outputLanguage),
        inputText: String(data.inputText),
        attachmentNames: [],
        model: 'gemini-4-hydrogen',
        promptVersion: 'v1.1-high-recall',
        latencyMs: Number(data.latencyMs ?? 0),
        tokensUsed: Number(data.tokensUsed ?? 0),
        estimatedCostUsd: 0,
        userApprovedAction: Boolean(data.userApprovedAction),
        createdAt: createdAtTs,
        result: {
          understanding: {
            detectedLanguage: String(data.inputLanguage),
            intent: 'saved_analysis',
            domain: data.domain as DomainId,
            secondaryDomains: [],
            summary: String(data.understandingSummary ?? ''),
          },
          extractedInfo: {
            entities: Array.isArray(data.extractedEntities) ? data.extractedEntities : [],
            dates: [],
            keyFacts: [],
            missingInformation: Array.isArray(data.missingInformation) ? data.missingInformation : [],
          },
          aiAnalysis: {
            responseText: String(data.aiAnalysis ?? ''),
            translatedOutput: String(data.translatedOutput ?? ''),
            originalLanguageText: String(data.inputText ?? ''),
            domainGuidanceNote: '',
            safetyAlert: false,
          },
          evidenceAndReferences: {
            verificationStatus: (data.verificationStatus ?? 'UNVERIFIED') as VerificationStatus,
            verificationNotice: String(data.verificationNote ?? 'Not independently verified.'),
            sources: [],
            conflictingClaims: [],
          },
          confidenceAndLimitations: {
            confidenceLevel: (data.confidenceLevel ?? 'MEDIUM') as 'HIGH' | 'MEDIUM' | 'LOW',
            uncertaintyNotes: [],
            limitations: [],
          },
          recommendedActions: {
            actions: Array.isArray(data.recommendedActions) ? data.recommendedActions : [],
            requiresUserApprovalBeforeAction: true,
          },
          nextSteps: Array.isArray(data.nextSteps) ? data.nextSteps : [],
        },
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function approveAnalysisActionInFirestore(analysisId: string): Promise<void> {
  if (!auth || !db) return;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = sanitizeId(analysisId);
  const path = `analyses/${safeId}`;
  try {
    await updateDoc(doc(db, 'analyses', safeId), {
      userApprovedAction: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSavedAnalysisFromFirestore(analysisId: string): Promise<void> {
  if (!auth || !db) return;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = sanitizeId(analysisId);
  const path = `analyses/${safeId}`;
  try {
    await deleteDoc(doc(db, 'analyses', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveTestRunToFirestore(run: EvaluationRun): Promise<void> {
  if (!auth || !db) {
    throw new Error('Cloud persistence is unavailable in offline mode.');
  }
  const firestore = db;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Verified Google sign-in is required to persist test runs.');
  }

  const runId = sanitizeId(run.id);
  const runPath = `test_runs/${runId}`;

  try {
    const runRef = doc(firestore, 'test_runs', runId);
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

    const batch = writeBatch(firestore);
    run.results.slice(0, 100).forEach((res, idx) => {
      const resultId = sanitizeId(`${res.testCaseId}_${idx}`);
      const resRef = doc(firestore, 'test_runs', runId, 'results', resultId);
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
  if (!auth || !db) return [];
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
  if (!auth || !db) {
    throw new Error('Cloud persistence is unavailable.');
  }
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
  if (!auth || !db) return [];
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
