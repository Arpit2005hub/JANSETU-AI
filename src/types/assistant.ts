import { DomainId, ModalityId, VerificationStatus } from './evaluation';

export type LanguageCode =
  | 'en'
  | 'hi'
  | 'hinglish'
  | 'bn'
  | 'mr'
  | 'ta'
  | 'te'
  | 'gu'
  | 'kn'
  | 'ml'
  | 'pa'
  | 'ur'
  | 'or'
  | 'as'
  | 'es'
  | 'fr';

export type PageId =
  | 'overview'
  | 'assistant'
  | 'healthcare'
  | 'agriculture'
  | 'education'
  | 'emergency'
  | 'traffic'
  | 'civic'
  | 'news'
  | 'multilingual'
  | 'verification'
  | 'evaluation'
  | 'performance'
  | 'reports'
  | 'settings';

export interface UploadedAttachment {
  fileName: string;
  mimeType: string;
  base64Data: string;
  sizeBytes: number;
}

export interface AssistantEvidenceItem {
  title: string;
  date?: string;
  reliability: 'OFFICIAL_PROVIDED' | 'USER_SUPPLIED' | 'UNVERIFIED';
  note: string;
}

export interface AssistantStructuredResult {
  understanding: {
    detectedLanguage: string;
    intent: string;
    domain: DomainId;
    secondaryDomains: DomainId[];
    summary: string;
  };
  extractedInfo: {
    entities: string[];
    dates: string[];
    keyFacts: string[];
    missingInformation: string[];
  };
  aiAnalysis: {
    responseText: string;
    translatedOutput: string;
    originalLanguageText: string;
    domainGuidanceNote: string;
    safetyAlert: boolean;
  };
  evidenceAndReferences: {
    verificationStatus: VerificationStatus;
    verificationNotice: string;
    sources: AssistantEvidenceItem[];
    conflictingClaims: string[];
  };
  confidenceAndLimitations: {
    confidenceLevel: 'HIGH' | 'MEDIUM' | 'LOW';
    uncertaintyNotes: string[];
    limitations: string[];
  };
  recommendedActions: {
    actions: string[];
    requiresUserApprovalBeforeAction: boolean;
  };
  nextSteps: string[];
  isDemo?: boolean;
}

export interface AssistantRunRecord {
  id: string;
  title: string;
  domain: DomainId;
  modality: ModalityId;
  workflowTask?: string;
  inputLanguage: string;
  outputLanguage: string;
  inputText: string;
  contextNotes?: string;
  attachmentNames: string[];
  result: AssistantStructuredResult;
  model: string;
  promptVersion: string;
  latencyMs: number;
  tokensUsed: number;
  estimatedCostUsd: number;
  userApprovedAction: boolean;
  isDemo?: boolean;
  createdAt: string;
}

export interface ApiTelemetryEntry {
  id: string;
  endpoint: string;
  method: string;
  statusCode: number;
  latencyMs: number;
  geminiLatencyMs?: number;
  fileProcessingMs?: number;
  tokensUsed?: number;
  estimatedCostUsd?: number;
  success: boolean;
  errorType?: string;
  timestamp: string;
}
