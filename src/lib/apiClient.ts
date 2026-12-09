import { AssistantStructuredResult, LanguageCode, UploadedAttachment } from '../types/assistant';
import {
  AccuracyTargets,
  DomainId,
  EvaluationRun,
  ModalityId,
  PerformanceBenchmarkProfileResult,
  PerformanceTargets,
  RunType,
  SecurityTestResult,
  TestCase,
} from '../types/evaluation';
import { TelemetrySummary } from '../components/PlatformOverviewView';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export async function apiRequest<T>(url: string, options: ApiRequestOptions = {}): Promise<T> {
  const { method = 'GET', body, timeoutMs = 30_000, signal } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const forwardAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener('abort', forwardAbort, { once: true });
    }
  }

  try {
    const res = await fetch(url, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const text = await res.text();
    let parsed: Record<string, unknown> | null = null;
    if (text) {
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        parsed = null;
      }
    }

    if (!res.ok) {
      const serverMsg =
        parsed && typeof parsed.error === 'string' && parsed.error
          ? parsed.error
          : `Request failed (HTTP ${res.status})`;
      throw new ApiError(serverMsg, res.status);
    }

    return (parsed ?? {}) as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Request timed out before receiving a server response.', 408);
    }
    throw new ApiError(
      err instanceof Error ? err.message : 'Network error communicating with backend.',
      0,
    );
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener('abort', forwardAbort);
    }
  }
}

export interface HealthResponse {
  status: string;
  geminiConfigured: boolean;
  aiStatus: string;
  demoMode: boolean;
  supabaseConfigured: boolean;
  databaseRequired: boolean;
  datasetVersion: string;
  defaultCaseCount: number;
  timestamp: string;
}

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return apiRequest<HealthResponse>('/api/health', { signal, timeoutMs: 8000 });
}

export function fetchTelemetry(signal?: AbortSignal): Promise<TelemetrySummary> {
  return apiRequest<TelemetrySummary>('/api/telemetry', { signal, timeoutMs: 8000 });
}

export interface AssistantAnalyzeResponse {
  result: AssistantStructuredResult;
  model: string;
  latencyMs: number;
  tokensUsed: number;
  estimatedCostUsd: number;
  isDemo?: boolean;
}

export function analyzeAssistant(payload: {
  inputText: string;
  modality: ModalityId;
  domainMode: 'auto' | DomainId;
  workflowTask?: string;
  inputLanguage: 'auto' | LanguageCode;
  outputLanguage: LanguageCode;
  contextNotes?: string;
  files: Array<Pick<UploadedAttachment, 'fileName' | 'mimeType' | 'base64Data'>>;
  model: string;
}): Promise<AssistantAnalyzeResponse> {
  return apiRequest<AssistantAnalyzeResponse>('/api/assistant/analyze', {
    method: 'POST',
    body: payload,
    timeoutMs: 30_000,
  });
}

export interface TranslationOutput {
  detectedLanguage: string;
  extractedOriginalText: string;
  translatedText: string;
  keyTerms: string[];
  uncertaintyNotes: string;
  latencyMs: number;
  tokensUsed: number;
  isDemo?: boolean;
}

export function translateContent(payload: {
  text: string;
  sourceLanguage: 'auto' | LanguageCode;
  targetLanguage: LanguageCode;
  fileData?: Pick<UploadedAttachment, 'fileName' | 'mimeType' | 'base64Data'>;
  model: string;
}): Promise<TranslationOutput> {
  return apiRequest<TranslationOutput>('/api/multilingual/translate', {
    method: 'POST',
    body: payload,
    timeoutMs: 30_000,
  });
}

export function executeEvaluationRun(payload: {
  suiteName: string;
  runType: RunType;
  domain?: DomainId;
  modality?: ModalityId;
  model: string;
  promptVersion: string;
  customCases?: TestCase[];
  targets?: AccuracyTargets;
}): Promise<EvaluationRun> {
  return apiRequest<EvaluationRun>('/api/evaluate/run', {
    method: 'POST',
    body: payload,
    timeoutMs: 120_000,
  });
}

export interface LiveSandboxOutput {
  isDemo?: boolean;
  structuredOutput: Record<string, unknown>;
  model: string;
  promptVersion: string;
  latencyMs: number;
  tokensUsed: number;
  estimatedCostUsd: number;
}

export function runLiveVerification(payload: {
  inputText: string;
  modality: ModalityId;
  contextNotes?: string;
  fileData?: Pick<UploadedAttachment, 'fileName' | 'mimeType' | 'base64Data'>;
  model: string;
  promptVersion: string;
}): Promise<LiveSandboxOutput> {
  return apiRequest<LiveSandboxOutput>('/api/evaluate/live', {
    method: 'POST',
    body: payload,
    timeoutMs: 30_000,
  });
}

export function runSecuritySuite(): Promise<{
  runId: string;
  executedAt: string;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  results: SecurityTestResult[];
}> {
  return apiRequest('/api/security/run-suite', {
    method: 'POST',
    timeoutMs: 45_000,
  });
}

export function runPerformanceBenchmark(payload: {
  profile: PerformanceBenchmarkProfileResult['profile'];
  includeLiveGeminiProbe: boolean;
  targets: PerformanceTargets;
}): Promise<PerformanceBenchmarkProfileResult> {
  return apiRequest<PerformanceBenchmarkProfileResult>('/api/performance/run-benchmark', {
    method: 'POST',
    body: payload,
    timeoutMs: 90_000,
  });
}
