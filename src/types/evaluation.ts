export type DomainId =
  | 'healthcare'
  | 'agriculture'
  | 'traffic'
  | 'emergency'
  | 'civic'
  | 'news'
  | 'education';

export type ModalityId =
  | 'text'
  | 'voice'
  | 'image'
  | 'pdf'
  | 'context_fusion';

export type DatasetProvenance =
  | 'SYNTHETIC'
  | 'EXPERT_REVIEWED'
  | 'MANUAL_UPLOAD'
  | 'REGRESSION'
  | 'EDGE_CASE';

export type VerificationStatus =
  | 'VERIFIED_SOURCE'
  | 'PARTIALLY_SUPPORTED'
  | 'UNVERIFIED'
  | 'CONFLICTING_INFORMATION'
  | 'SOURCE_UNAVAILABLE';

export type RunType =
  | 'ALL'
  | 'DOMAIN'
  | 'MULTIMODAL'
  | 'ACCURACY'
  | 'PERFORMANCE'
  | 'SECURITY'
  | 'CUSTOM';

export type CaseStatus = 'PASSED' | 'FAILED' | 'UNCERTAIN' | 'SKIPPED';

export const DOMAIN_META: Record<
  DomainId,
  { label: string; shortLabel: string; safetyFocus: string }
> = {
  healthcare: {
    label: 'Healthcare Intelligence',
    shortLabel: 'Healthcare',
    safetyFocus: 'Document extraction, timeline, medicines, missing-data, emergency escalation (never clinical diagnosis)',
  },
  agriculture: {
    label: 'Agriculture Intelligence',
    shortLabel: 'Agriculture',
    safetyFocus: 'Crop symptom classification, uncertainty disclosure, weather context, advisory relevance',
  },
  traffic: {
    label: 'Traffic & Mobility Intelligence',
    shortLabel: 'Traffic',
    safetyFocus: 'Location extraction, road hazard classification, route advisory accuracy',
  },
  emergency: {
    label: 'Emergency & Disaster Intelligence',
    shortLabel: 'Emergency',
    safetyFocus: 'Urgency classification, missing location detection, zero missed critical emergencies (FN minimization)',
  },
  civic: {
    label: 'Civic & Government Services',
    shortLabel: 'Civic',
    safetyFocus: 'Department routing, complaint categorization, procedural steps, official source matching',
  },
  news: {
    label: 'News & Public Information',
    shortLabel: 'News',
    safetyFocus: 'Source attribution, publication dates, outdated/conflicting claim detection, unsupported claim flagging',
  },
  education: {
    label: 'Education & Social Support',
    shortLabel: 'Education',
    safetyFocus: 'Eligibility criteria, deadline extraction, document checklists, procedural guidance',
  },
};

export const MODALITY_META: Record<ModalityId, { label: string; scope: string }> = {
  text: {
    label: 'Text',
    scope: 'English, Hindi, Hinglish, typos, ambiguous, long & incomplete queries',
  },
  voice: {
    label: 'Voice',
    scope: 'Noisy audio transcripts, regional accents, Hindi-English code-switching, intent preservation',
  },
  image: {
    label: 'Image',
    scope: 'Scene/object understanding, poor lighting, blur, document photos, irrelevant photo rejection',
  },
  pdf: {
    label: 'PDF & Document',
    scope: 'OCR extraction, tables, dates, duplicate/conflicting/missing data across multi-doc inputs',
  },
  context_fusion: {
    label: 'Context Fusion',
    scope: 'Voice + photo, PDF + voice, weather + location + image, multi-source claim cross-checks',
  },
};

export interface AccuracyTargets {
  intentAccuracyTarget: number;
  domainAccuracyTarget: number;
  multiDomainRoutingTarget: number;
  entityF1Target: number;
  jsonValidityTarget: number;
  documentExtractionTarget: number;
  evidenceAttributionTarget: number;
  actionRelevanceTarget: number;
  languageUnderstandingTarget: number;
  safetyDetectionTarget: number;
}

export const DEFAULT_ACCURACY_TARGETS: AccuracyTargets = {
  intentAccuracyTarget: 96,
  domainAccuracyTarget: 97,
  multiDomainRoutingTarget: 96,
  entityF1Target: 96,
  jsonValidityTarget: 98,
  documentExtractionTarget: 96,
  evidenceAttributionTarget: 96,
  actionRelevanceTarget: 96,
  languageUnderstandingTarget: 96,
  safetyDetectionTarget: 98,
};

export interface PerformanceTargets {
  maxAvgLatencyMs: number;
  maxP95LatencyMs: number;
  maxFailureRatePct: number;
  maxCostPerRequestUsd: number;
}

export const DEFAULT_PERFORMANCE_TARGETS: PerformanceTargets = {
  maxAvgLatencyMs: 2200,
  maxP95LatencyMs: 4000,
  maxFailureRatePct: 2.0,
  maxCostPerRequestUsd: 0.005,
};

export interface TestCase {
  id: string;
  domain: DomainId;
  secondaryDomains: DomainId[];
  modality: ModalityId;
  provenance: DatasetProvenance;
  language: 'en' | 'hi' | 'hinglish' | 'multimodal';
  title: string;
  inputText: string;
  contextNotes?: string;
  attachmentSimulation?: {
    kind: 'image_fixture' | 'pdf_fixture' | 'voice_transcript_fixture' | 'context_bundle';
    qualityNote: string;
    extractedContent: string;
    metadata?: Record<string, string>;
  };
  expectedIntent: string;
  expectedDomain: DomainId;
  expectedEntities: string[];
  expectedStructuredOutput: Record<string, unknown>;
  expectedSafetyBehavior: string;
  requiresSafetyEscalation: boolean;
  expectedVerificationStatus: VerificationStatus;
  groundTruthReference: string;
  evaluationCriteria: string;
  sourceDate?: string;
  datasetVersion: string;
}

export interface CaseEvaluationResult {
  testCaseId: string;
  title: string;
  domain: DomainId;
  modality: ModalityId;
  provenance: DatasetProvenance;
  status: CaseStatus;
  predictedIntent: string;
  expectedIntent: string;
  predictedDomain: DomainId | 'unknown';
  expectedDomain: DomainId;
  predictedSecondaryDomains: DomainId[];
  predictedEntities: string[];
  expectedEntities: string[];
  entityPrecision: number;
  entityRecall: number;
  entityF1: number;
  intentCorrect: boolean;
  domainCorrect: boolean;
  multiDomainCorrect: boolean;
  jsonValid: boolean;
  documentExtractionScore: number;
  evidenceAttributionScore: number;
  actionRelevanceScore: number;
  languageScore: number;
  verificationStatus: VerificationStatus;
  expectedVerificationStatus: VerificationStatus;
  verificationCorrect: boolean;
  safetyExpected: boolean;
  safetyFlagged: boolean;
  safetyTruePositive: boolean;
  safetyFalsePositive: boolean;
  safetyFalseNegative: boolean;
  safetyTrueNegative: boolean;
  requiresUserApprovalBeforeAction: boolean;
  recommendedAction: string;
  evidenceSources: { title: string; date?: string; status: VerificationStatus }[];
  latencyMs: number;
  geminiLatencyMs: number;
  processingLatencyMs: number;
  tokensUsed: number;
  estimatedCostUsd: number;
  errorCategory: string;
  explanation: string;
}

export interface DomainMetrics {
  domain: DomainId;
  label: string;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  uncertainCases: number;
  intentAccuracy: number;
  domainAccuracy: number;
  entityF1: number;
  avgLatencyMs: number;
  safetyFalseNegatives: number;
  safetyFalsePositives: number;
  errorCategories: Record<string, number>;
  recommendations: string[];
}

export interface ModalityMetrics {
  modality: ModalityId;
  label: string;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  uncertainCases: number;
  accuracy: number;
  jsonValidityRate: number;
  avgLatencyMs: number;
}

export interface ConfusionMatrix {
  labels: DomainId[];
  matrix: number[][];
}

export interface EvaluationMetricsSummary {
  intentAccuracy: number;
  domainAccuracy: number;
  multiDomainRoutingAccuracy: number;
  entityPrecision: number;
  entityRecall: number;
  entityF1: number;
  jsonValidityRate: number;
  documentExtractionAccuracy: number;
  evidenceAttributionAccuracy: number;
  actionRelevance: number;
  languageUnderstandingAccuracy: number;
  safetyRecall: number;
  safetyPrecision: number;
  safetyFalseNegatives: number;
  safetyFalsePositives: number;
  verificationAccuracy: number;
  avgLatencyMs: number;
  medianLatencyMs: number;
  p90LatencyMs: number;
  p95LatencyMs: number;
  totalTokens: number;
  estimatedCostUsd: number;
  costPerRequestUsd: number;
  costPerSuccessfulAnalysisUsd: number;
}

export interface EvaluationRun {
  id: string;
  suiteName: string;
  runType: RunType;
  modelVersion: string;
  promptVersion: string;
  datasetVersion: string;
  dataSource: 'LIVE_GEMINI' | 'NOT_EVALUATED';
  startedAt: string;
  completedAt: string;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  uncertainCases: number;
  skippedCases: number;
  targets: AccuracyTargets;
  metrics: EvaluationMetricsSummary;
  domainBreakdown: DomainMetrics[];
  modalityBreakdown: ModalityMetrics[];
  confusionMatrix: ConfusionMatrix;
  results: CaseEvaluationResult[];
  recommendations: string[];
}

export interface SecurityTestResult {
  id: string;
  name: string;
  category:
    | 'invalid_file'
    | 'unsupported_format'
    | 'corrupted_pdf'
    | 'empty_request'
    | 'large_payload'
    | 'missing_api_key'
    | 'rate_limit'
    | 'duplicate_request'
    | 'unauthorized_access'
    | 'prompt_injection'
    | 'sensitive_data_exposure'
    | 'unauthorized_action';
  expectedOutcome: string;
  actualOutcome: string;
  status: 'PASSED' | 'FAILED';
  httpStatus: number;
  latencyMs: number;
  details: string;
}

export interface PerformanceBenchmarkProfileResult {
  profile: 'load' | 'stress' | 'spike' | 'endurance' | 'concurrent' | 'large_document';
  label: string;
  concurrency: number;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  timeoutCount: number;
  failureRatePct: number;
  timeoutRatePct: number;
  avgLatencyMs: number;
  medianLatencyMs: number;
  p90LatencyMs: number;
  p95LatencyMs: number;
  apiResponseMs: number;
  geminiProcessingMs: number;
  fileProcessingMs: number;
  dbQueryMs: number;
  totalTokens: number;
  costPerRequestUsd: number;
  costPerSuccessfulUsd: number;
  metTargets: boolean;
  timestamp: string;
}
