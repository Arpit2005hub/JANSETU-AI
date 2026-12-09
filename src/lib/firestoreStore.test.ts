import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AssistantRunRecord } from '../types/assistant';

const mockDoc = vi.fn((_db, ...segments: string[]) => ({ path: segments.join('/') }));
const mockSetDoc = vi.fn();
const mockGetDoc = vi.fn();
const mockGetDocs = vi.fn();
const mockWriteBatch = vi.fn(() => ({
  set: vi.fn(),
  commit: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db, ...segments: string[]) => ({ path: segments.join('/') })),
  deleteDoc: vi.fn(),
  doc: mockDoc,
  getDoc: mockGetDoc,
  getDocs: mockGetDocs,
  limit: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn((...args: unknown[]) => args),
  serverTimestamp: vi.fn(() => 'SERVER_TS'),
  setDoc: mockSetDoc,
  updateDoc: vi.fn(),
  where: vi.fn(),
  writeBatch: mockWriteBatch,
}));

const mockFirebaseState = {
  auth: null as { currentUser: { uid: string; email?: string; emailVerified: boolean } | null } | null,
  db: null as Record<string, unknown> | null,
};

vi.mock('./firebase', () => ({
  get auth() {
    return mockFirebaseState.auth;
  },
  get db() {
    return mockFirebaseState.db;
  },
  OperationType: {
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    LIST: 'list',
    GET: 'get',
    WRITE: 'write',
  },
  handleFirestoreError: vi.fn((err: unknown) => {
    throw err instanceof Error ? err : new Error(String(err));
  }),
}));

describe('firestoreStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFirebaseState.auth = null;
    mockFirebaseState.db = null;
  });

  const sampleRecord: AssistantRunRecord = {
    id: 'anl_test_1',
    title: 'PM-KISAN Eligibility',
    domain: 'civic',
    modality: 'text',
    workflowTask: 'Scheme Check',
    inputLanguage: 'en',
    outputLanguage: 'hi',
    inputText: 'PM-KISAN status query',
    attachmentNames: [],
    model: 'gemini-4-hydrogen',
    promptVersion: 'v1.1',
    latencyMs: 120,
    tokensUsed: 150,
    estimatedCostUsd: 0.0001,
    userApprovedAction: false,
    createdAt: '2026-12-09T00:00:00.000Z',
    result: {
      understanding: {
        detectedLanguage: 'en',
        intent: 'scheme_status',
        domain: 'civic',
        secondaryDomains: [],
        summary: 'Checking PM-KISAN portal.',
      },
      extractedInfo: {
        entities: ['PM-KISAN'],
        dates: [],
        keyFacts: [],
        missingInformation: [],
      },
      aiAnalysis: {
        responseText: 'Verify eKYC on pmkisan.gov.in.',
        translatedOutput: 'pmkisan.gov.in पर eKYC जांचें।',
        originalLanguageText: 'PM-KISAN status query',
        domainGuidanceNote: 'Official portal guidance.',
        safetyAlert: false,
      },
      evidenceAndReferences: {
        verificationStatus: 'VERIFIED_SOURCE',
        verificationNotice: 'Official scheme portal.',
        sources: [
          {
            title: 'pmkisan.gov.in',
            reliability: 'OFFICIAL_PROVIDED',
            note: 'Official scheme portal.',
          },
        ],
        conflictingClaims: [],
      },
      confidenceAndLimitations: {
        confidenceLevel: 'HIGH',
        uncertaintyNotes: [],
        limitations: [],
      },
      recommendedActions: {
        actions: ['Check beneficiary list'],
        requiresUserApprovalBeforeAction: true,
      },
      nextSteps: ['Open pmkisan.gov.in'],
    },
  };

  it('gracefully handles missing Firebase config for read/optional operations', async () => {
    const store = await import('./firestoreStore');
    await expect(store.syncUserProfile({ preferredLanguage: 'en' })).resolves.toBeNull();
    await expect(store.loadSavedAnalysesFromFirestore()).resolves.toEqual([]);
    await expect(store.loadTestRunsFromFirestore([])).resolves.toEqual([]);
    await expect(store.saveAnalysisToFirestore(sampleRecord)).rejects.toThrow(
      /Cloud persistence is unavailable/,
    );
  });

  it('persists verified user analysis with ownerId and loads it back', async () => {
    mockFirebaseState.auth = {
      currentUser: { uid: 'user_abc', email: 'eval@jansetu.test', emailVerified: true },
    };
    mockFirebaseState.db = { initialized: true };
    mockSetDoc.mockResolvedValue(undefined);
    mockGetDocs.mockResolvedValue({
      docs: [
        {
          id: 'anl_test_1',
          data: () => ({
            id: 'anl_test_1',
            ownerId: 'user_abc',
            title: 'PM-KISAN Eligibility',
            domain: 'civic',
            modality: 'text',
            inputLanguage: 'en',
            outputLanguage: 'hi',
            inputText: 'PM-KISAN status query',
            understandingSummary: 'Checking PM-KISAN portal.',
            aiAnalysis: 'Verify eKYC on pmkisan.gov.in.',
            translatedOutput: 'pmkisan.gov.in पर eKYC जांचें।',
            verificationStatus: 'VERIFIED_SOURCE',
            verificationNote: 'Official scheme portal.',
            confidenceLevel: 'HIGH',
            extractedEntities: ['PM-KISAN'],
            missingInformation: [],
            recommendedActions: ['Check beneficiary list'],
            nextSteps: ['Open pmkisan.gov.in'],
            userApprovedAction: false,
            latencyMs: 120,
            tokensUsed: 150,
            createdAt: { toDate: () => new Date('2026-12-09T00:00:00.000Z') },
          }),
        },
      ],
    });

    const store = await import('./firestoreStore');
    await store.saveAnalysisToFirestore(sampleRecord);

    expect(mockSetDoc).toHaveBeenCalledWith(
      { path: 'analyses/anl_test_1' },
      expect.objectContaining({
        id: 'anl_test_1',
        ownerId: 'user_abc',
        domain: 'civic',
      }),
    );

    const loaded = await store.loadSavedAnalysesFromFirestore();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe('anl_test_1');
    expect(loaded[0].domain).toBe('civic');
  });
});
