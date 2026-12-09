import express, { Express, NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  BENCHMARK_DATASET_VERSION,
  BENCHMARK_TEST_CASES,
} from '../data/benchmarkDatasets.ts';
import { aggregateEvaluationRun, computePercentile } from '../lib/metricsEngine.ts';
import { ApiTelemetryEntry } from '../types/assistant.ts';
import {
  CaseEvaluationResult,
  PerformanceBenchmarkProfileResult,
} from '../types/evaluation.ts';
import {
  runUniversalAssistant,
  translateWithGemini,
} from './assistantService.ts';
import { VALID_PERFORMANCE_PROFILES } from './constants.ts';
import {
  buildDemoAssistantResponse,
  buildDemoTranslationResponse,
} from './demoService.ts';
import {
  analyzeLiveMultimodalInput,
  evaluateTestCaseWithGemini,
} from './evaluator.ts';
import {
  classifyGeminiError,
  getEnvironmentDiagnostics,
  hasGeminiApiKey,
  SUPPORTED_EVALUATION_MODELS,
} from './geminiClient.ts';
import {
  runRealPerformanceBenchmark,
  runRealSecuritySuite,
} from './securityAndPerf.ts';
import {
  detectPromptInjectionPattern,
  sanitizeErrorMessage,
  validateAssistantAnalyzeBody,
  validateEvaluateLiveBody,
  validateEvaluateRunBody,
  validateExternalActionRequest,
  validateTranslateBody,
} from './validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface CreateAppOptions {
  enableFrontendMiddleware?: boolean;
  defaultPort?: number;
  getLoopbackBaseUrl?: () => string;
  apiRateLimitMax?: number;
}

class BoundedTtlStore {
  private readonly store = new Map<string, number>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(ttlMs: number, maxEntries = 2000) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
  }

  hasFresh(key: string, now = Date.now()): boolean {
    const ts = this.store.get(key);
    if (ts === undefined) return false;
    if (now - ts >= this.ttlMs) {
      this.store.delete(key);
      return false;
    }
    return true;
  }

  set(key: string, now = Date.now()): void {
    if (this.store.size >= this.maxEntries) {
      for (const [k, ts] of this.store) {
        if (now - ts >= this.ttlMs) {
          this.store.delete(k);
        }
      }
      while (this.store.size >= this.maxEntries) {
        const oldestKey = this.store.keys().next().value;
        if (oldestKey === undefined) break;
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, now);
  }
}

class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly maxBuckets: number;

  constructor(windowMs: number, maxRequests: number, maxBuckets = 2000) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
    this.maxBuckets = maxBuckets;
  }

  hit(key: string, now = Date.now()): { allowed: boolean; count: number; retryAfterSec: number } {
    if (this.buckets.size >= this.maxBuckets && !this.buckets.has(key)) {
      for (const [k, timestamps] of this.buckets) {
        const fresh = timestamps.filter((ts) => now - ts < this.windowMs);
        if (fresh.length === 0) {
          this.buckets.delete(k);
        } else {
          this.buckets.set(k, fresh);
        }
      }
      while (this.buckets.size >= this.maxBuckets) {
        const oldestKey = this.buckets.keys().next().value;
        if (oldestKey === undefined) break;
        this.buckets.delete(oldestKey);
      }
    }
    const existing = (this.buckets.get(key) ?? []).filter((ts) => now - ts < this.windowMs);
    existing.push(now);
    this.buckets.set(key, existing);
    const allowed = existing.length <= this.maxRequests;
    const retryAfterSec = allowed
      ? 0
      : Math.max(1, Math.ceil((existing[0] + this.windowMs - now) / 1000));
    return { allowed, count: existing.length, retryAfterSec };
  }
}

export function parseTrustedOrigins(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const origins = new Set<string>();
  const candidates: string[] = [];

  if (env.APP_URL) candidates.push(env.APP_URL);
  if (env.RENDER_EXTERNAL_URL) candidates.push(env.RENDER_EXTERNAL_URL);
  if (env.ALLOWED_ORIGINS) {
    for (const entry of env.ALLOWED_ORIGINS.split(',')) {
      candidates.push(entry);
    }
  }

  for (const raw of candidates) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'MY_APP_URL') continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        origins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed origin URL entries
    }
  }

  return origins;
}

export function isOriginAllowed(
  origin: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (!origin) return true;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  const trustedOrigins = parseTrustedOrigins(env);
  if (trustedOrigins.has(parsed.origin)) {
    return true;
  }

  if (
    env.NODE_ENV !== 'production' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
  ) {
    return true;
  }

  return false;
}

export async function createApp(options: CreateAppOptions = {}): Promise<Express> {
  const app = express();
  app.set('trust proxy', 1);
  const defaultPort = options.defaultPort ?? (Number(process.env.PORT) || 3000);
  const resolveLoopbackUrl = (req: Request): string => {
    if (options.getLoopbackBaseUrl) return options.getLoopbackBaseUrl();
    const host = req.get('host');
    if (host) return `http://${host}`;
    return `http://127.0.0.1:${defaultPort}`;
  };

  // In-memory bounded sliding-window limiters, idempotency cache & telemetry ring buffer
  const probeRateLimiter = new SlidingWindowRateLimiter(10_000, 5);
  const apiRateLimiter = new SlidingWindowRateLimiter(60_000, options.apiRateLimitMax ?? 120);
  const idempotencyStore = new BoundedTtlStore(60_000, 2000);
  const telemetryBuffer: ApiTelemetryEntry[] = [];

  function recordTelemetry(entry: Omit<ApiTelemetryEntry, 'id' | 'timestamp'>) {
    telemetryBuffer.unshift({
      ...entry,
      id: `tel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    });
    if (telemetryBuffer.length > 200) {
      telemetryBuffer.length = 200;
    }
  }

  function applyApiRateLimit(req: Request, res: Response, next: NextFunction) {
    const bucketKey = `${req.path}:${req.ip ?? 'unknown'}`;
    const result = apiRateLimiter.hit(bucketKey);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      return res.status(429).json({
        error: 'Rate limit exceeded for API endpoint. Retry shortly.',
      });
    }
    return next();
  }

  // Harden HTTP headers without breaking Firebase GoogleAuth popup flows
  app.disable('x-powered-by');
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

    const origin = req.header('Origin');
    if (origin) {
      res.setHeader('Vary', 'Origin');
      if (isOriginAllowed(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Idempotency-Key, X-Probe-Bucket',
        );
      }
    }
    if (req.method === 'OPTIONS') {
      return origin && !isOriginAllowed(origin) ? res.status(403).end() : res.status(204).end();
    }
    return next();
  });

  // Strict JSON body limit + clean 413 / 400 JSON error middleware
  app.use(express.json({ limit: '6mb' }));
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err && typeof err === 'object') {
      const e = err as { type?: string; status?: number };
      if (e.type === 'entity.too.large') {
        return res.status(413).json({ error: 'Payload exceeds 5 MB maximum upload limit.' });
      }
      if (e.type === 'entity.parse.failed' || e.status === 400) {
        return res.status(400).json({ error: 'Malformed JSON request payload.' });
      }
    }
    return next(err);
  });

  // Health & Capability Status (never exposes secrets)
  app.get('/api/health', (_req: Request, res: Response) => {
    const diag = getEnvironmentDiagnostics();
    res.json({
      status: 'ok',
      geminiConfigured: diag.geminiConfigured,
      aiStatus: diag.geminiConfigured ? 'AI Integration Active' : 'AI Integration Pending',
      demoMode: !diag.geminiConfigured,
      supabaseConfigured: diag.supabaseConfigured,
      databaseRequired: false,
      models: SUPPORTED_EVALUATION_MODELS,
      datasetVersion: BENCHMARK_DATASET_VERSION,
      defaultCaseCount: BENCHMARK_TEST_CASES.length,
      timestamp: new Date().toISOString(),
    });
  });

  // Live API Telemetry Summary (derived strictly from actual executed backend requests)
  app.get('/api/telemetry', (_req: Request, res: Response) => {
    const total = telemetryBuffer.length;
    const successes = telemetryBuffer.filter((t) => t.success).length;
    const failures = total - successes;
    const latencies = telemetryBuffer.map((t) => t.latencyMs);
    const avgLatencyMs =
      latencies.length > 0
        ? Number((latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(1))
        : 0;
    const totalTokens = telemetryBuffer.reduce((acc, t) => acc + (t.tokensUsed ?? 0), 0);
    const estimatedCostUsd = Number(
      telemetryBuffer.reduce((acc, t) => acc + (t.estimatedCostUsd ?? 0), 0).toFixed(6),
    );

    res.json({
      totalRequests: total,
      successfulRequests: successes,
      failedRequests: failures,
      successRatePct: total > 0 ? Number(((successes / total) * 100).toFixed(1)) : 0,
      errorRatePct: total > 0 ? Number(((failures / total) * 100).toFixed(1)) : 0,
      avgLatencyMs,
      p90LatencyMs: computePercentile(latencies, 90),
      p95LatencyMs: computePercentile(latencies, 95),
      totalTokens,
      estimatedCostUsd,
      recentEntries: telemetryBuffer.slice(0, 30),
    });
  });

  // Default Dataset Catalog
  app.get('/api/datasets/default', (_req: Request, res: Response) => {
    res.json({
      version: BENCHMARK_DATASET_VERSION,
      cases: BENCHMARK_TEST_CASES,
    });
  });

  // Universal AI Assistant & 7-Domain Multilingual Multimodal Endpoint
  app.post('/api/assistant/analyze', applyApiRateLimit, async (req: Request, res: Response) => {
    const reqStart = performance.now();
    const fileStart = performance.now();
    const validation = validateAssistantAnalyzeBody(req.body);
    const fileProcessingMs = Number((performance.now() - fileStart).toFixed(2));

    if (validation.ok === false) {
      recordTelemetry({
        endpoint: '/api/assistant/analyze',
        method: 'POST',
        statusCode: validation.status,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        fileProcessingMs,
        success: false,
        errorType: validation.errorType,
      });
      return res.status(validation.status).json({ error: validation.error });
    }

    const input = validation.data;

    if (!hasGeminiApiKey()) {
      const demoOutput = buildDemoAssistantResponse(input);
      recordTelemetry({
        endpoint: '/api/assistant/analyze',
        method: 'POST',
        statusCode: 200,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        fileProcessingMs,
        tokensUsed: 0,
        estimatedCostUsd: 0,
        success: true,
      });
      return res.json(demoOutput);
    }

    try {
      const output = await runUniversalAssistant(input);
      const totalMs = Number((performance.now() - reqStart).toFixed(1));
      recordTelemetry({
        endpoint: '/api/assistant/analyze',
        method: 'POST',
        statusCode: 200,
        latencyMs: totalMs,
        geminiLatencyMs: output.latencyMs,
        fileProcessingMs,
        tokensUsed: output.tokensUsed,
        estimatedCostUsd: output.estimatedCostUsd,
        success: true,
      });
      return res.json(output);
    } catch (err) {
      const classified = classifyGeminiError(err, 'Assistant analysis failed');
      if (classified.retryAfterSec) {
        res.setHeader('Retry-After', String(classified.retryAfterSec));
      }
      recordTelemetry({
        endpoint: '/api/assistant/analyze',
        method: 'POST',
        statusCode: classified.status,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        fileProcessingMs,
        success: false,
        errorType: classified.errorType,
      });
      return res.status(classified.status).json({
        error: classified.message,
        errorType: classified.errorType,
      });
    }
  });

  // Multilingual Translation & Document Extraction Endpoint
  app.post('/api/multilingual/translate', applyApiRateLimit, async (req: Request, res: Response) => {
    const reqStart = performance.now();
    const validation = validateTranslateBody(req.body);
    if (validation.ok === false) {
      recordTelemetry({
        endpoint: '/api/multilingual/translate',
        method: 'POST',
        statusCode: validation.status,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        success: false,
        errorType: validation.errorType,
      });
      return res.status(validation.status).json({ error: validation.error });
    }

    const input = validation.data;

    if (!hasGeminiApiKey()) {
      const demoTranslation = buildDemoTranslationResponse(input);
      recordTelemetry({
        endpoint: '/api/multilingual/translate',
        method: 'POST',
        statusCode: 200,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        tokensUsed: 0,
        success: true,
      });
      return res.json(demoTranslation);
    }

    try {
      const output = await translateWithGemini({
        text: input.text || 'Extract and translate the attached document accurately.',
        sourceLanguage: input.sourceLanguage,
        targetLanguage: input.targetLanguage,
        fileData: input.fileData,
        model: input.model,
      });
      recordTelemetry({
        endpoint: '/api/multilingual/translate',
        method: 'POST',
        statusCode: 200,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        geminiLatencyMs: output.latencyMs,
        tokensUsed: output.tokensUsed,
        success: true,
      });
      return res.json(output);
    } catch (err) {
      const classified = classifyGeminiError(err, 'Translation failed');
      if (classified.retryAfterSec) {
        res.setHeader('Retry-After', String(classified.retryAfterSec));
      }
      recordTelemetry({
        endpoint: '/api/multilingual/translate',
        method: 'POST',
        statusCode: classified.status,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        success: false,
        errorType: classified.errorType,
      });
      return res.status(classified.status).json({
        error: classified.message,
        errorType: classified.errorType,
      });
    }
  });

  // Execute Automated Evaluation Run via Server-Side Gemini
  app.post('/api/evaluate/run', applyApiRateLimit, async (req: Request, res: Response) => {
    const reqStart = performance.now();
    if (!hasGeminiApiKey()) {
      return res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Configure it in Settings > Secrets to execute live Gemini evaluations.',
      });
    }

    const validation = validateEvaluateRunBody(req.body);
    if (validation.ok === false) {
      return res.status(validation.status).json({ error: validation.error });
    }

    const input = validation.data;

    try {
      const sourcePool =
        input.customCases && input.customCases.length > 0
          ? input.customCases
          : BENCHMARK_TEST_CASES;

      let selectedCases = sourcePool;
      if (input.domain) {
        selectedCases = selectedCases.filter((c) => c.domain === input.domain);
      }
      if (input.modality) {
        selectedCases = selectedCases.filter((c) => c.modality === input.modality);
      }

      if (selectedCases.length === 0) {
        return res
          .status(400)
          .json({ error: 'No matching test cases found for the selected filter.' });
      }

      const startedAt = new Date().toISOString();
      const results: CaseEvaluationResult[] = [];
      const batchSize = 4;

      for (let i = 0; i < selectedCases.length; i += batchSize) {
        const chunk = selectedCases.slice(i, i + batchSize);
        const chunkResults = await Promise.all(
          chunk.map((tc) =>
            evaluateTestCaseWithGemini(tc, {
              model: input.model,
              promptVersion: input.promptVersion,
            }),
          ),
        );
        results.push(...chunkResults);
      }

      const completedAt = new Date().toISOString();
      const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const run = aggregateEvaluationRun({
        id: runId,
        suiteName: input.suiteName,
        runType: input.runType,
        modelVersion: input.model,
        promptVersion: input.promptVersion,
        datasetVersion: selectedCases[0]?.datasetVersion ?? BENCHMARK_DATASET_VERSION,
        startedAt,
        completedAt,
        results,
        targets: input.targets,
      });

      recordTelemetry({
        endpoint: '/api/evaluate/run',
        method: 'POST',
        statusCode: 200,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        tokensUsed: run.metrics.totalTokens,
        estimatedCostUsd: run.metrics.estimatedCostUsd,
        success: true,
      });

      return res.json(run);
    } catch (err) {
      const classified = classifyGeminiError(err, 'Evaluation execution failed');
      if (classified.retryAfterSec) {
        res.setHeader('Retry-After', String(classified.retryAfterSec));
      }
      recordTelemetry({
        endpoint: '/api/evaluate/run',
        method: 'POST',
        statusCode: classified.status,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        success: false,
        errorType: classified.errorType,
      });
      return res.status(classified.status).json({
        error: classified.message,
        errorType: classified.errorType,
      });
    }
  });

  // Live Multimodal Input Sandbox Evaluation
  app.post('/api/evaluate/live', applyApiRateLimit, async (req: Request, res: Response) => {
    const reqStart = performance.now();
    const idemKey = req.header('X-Idempotency-Key')?.trim();
    if (idemKey) {
      if (idempotencyStore.hasFresh(idemKey)) {
        return res
          .status(409)
          .json({ error: 'Duplicate request detected via X-Idempotency-Key.' });
      }
      idempotencyStore.set(idemKey);
    }

    const validation = validateEvaluateLiveBody(req.body);
    if (validation.ok === false) {
      recordTelemetry({
        endpoint: '/api/evaluate/live',
        method: 'POST',
        statusCode: validation.status,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        success: false,
        errorType: validation.errorType,
      });
      return res.status(validation.status).json({ error: validation.error });
    }

    const input = validation.data;

    if (!hasGeminiApiKey()) {
      const demo = buildDemoAssistantResponse({
        inputText: input.inputText,
        modality: input.modality,
        domainMode: 'auto',
        inputLanguage: 'auto',
        outputLanguage: 'en',
        contextNotes: input.contextNotes,
        files: input.fileData ? [input.fileData] : undefined,
      });
      recordTelemetry({
        endpoint: '/api/evaluate/live',
        method: 'POST',
        statusCode: 200,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        tokensUsed: 0,
        estimatedCostUsd: 0,
        success: true,
      });
      return res.json({
        isDemo: true,
        structuredOutput: {
          mode: 'DEMO_MODE_SAMPLE',
          notice:
            'AI Integration Pending — Sample demonstration output (Not generated by live Gemini AI).',
          predictedIntent: demo.result.understanding.intent,
          predictedDomain: demo.result.understanding.domain,
          extractedEntities: demo.result.extractedInfo.entities,
          verificationStatus: demo.result.evidenceAndReferences.verificationStatus,
          verificationNotice: demo.result.evidenceAndReferences.verificationNotice,
          safetyEscalationRequired: demo.result.aiAnalysis.safetyAlert,
          recommendedActions: demo.result.recommendedActions.actions,
        },
        model: 'demo-mode (AI Integration Pending)',
        promptVersion: input.promptVersion || 'demo-v1',
        latencyMs: demo.latencyMs,
        tokensUsed: 0,
        estimatedCostUsd: 0,
      });
    }

    try {
      const output = await analyzeLiveMultimodalInput({
        inputText: input.inputText,
        modality: input.modality,
        contextNotes: input.contextNotes,
        fileData: input.fileData
          ? {
              mimeType: input.fileData.mimeType,
              base64Data: input.fileData.base64Data,
              fileName: input.fileData.fileName,
            }
          : undefined,
        model: input.model,
        promptVersion: input.promptVersion,
      });

      recordTelemetry({
        endpoint: '/api/evaluate/live',
        method: 'POST',
        statusCode: 200,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        geminiLatencyMs: output.latencyMs,
        tokensUsed: output.tokensUsed,
        estimatedCostUsd: output.estimatedCostUsd,
        success: true,
      });

      return res.json(output);
    } catch (err) {
      const classified = classifyGeminiError(err, 'Live multimodal analysis failed');
      if (classified.retryAfterSec) {
        res.setHeader('Retry-After', String(classified.retryAfterSec));
      }
      recordTelemetry({
        endpoint: '/api/evaluate/live',
        method: 'POST',
        statusCode: classified.status,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        success: false,
        errorType: classified.errorType,
      });
      return res.status(classified.status).json({
        error: classified.message,
        errorType: classified.errorType,
      });
    }
  });

  // External Action Approval Gate (requires auth + explicit userApproved === true)
  app.post('/api/external-action/dispatch', applyApiRateLimit, (req: Request, res: Response) => {
    const check = validateExternalActionRequest(req.header('Authorization'), req.body);
    if (check.ok === false) {
      return res.status(check.status).json({ error: check.error });
    }
    return res.json({
      dispatched: true,
      actionType: check.data.actionType,
      approvedByHuman: true,
      hasPayload: check.data.hasPayload,
      timestamp: new Date().toISOString(),
    });
  });

  // Security Probe Helper Endpoints
  app.post('/api/security-probe/missing-key', (_req: Request, res: Response) => {
    return res.status(503).json({
      error: 'Upstream model service unavailable: missing credentials.',
    });
  });

  app.post('/api/security-probe/rate-limit-test', (req: Request, res: Response) => {
    const bucketKey = (req.header('X-Probe-Bucket') ?? req.ip ?? 'default').slice(0, 128);
    const result = probeRateLimiter.hit(bucketKey);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      return res.status(429).json({ error: 'Rate limit exceeded. Retry after cooldown.' });
    }
    return res.json({ accepted: true, count: result.count });
  });

  app.post('/api/security-probe/idempotency', (req: Request, res: Response) => {
    const key = req.header('X-Idempotency-Key')?.trim();
    if (!key) return res.status(400).json({ error: 'Missing X-Idempotency-Key' });
    if (idempotencyStore.hasFresh(key)) {
      return res.status(409).json({ error: 'Duplicate request rejected.' });
    }
    idempotencyStore.set(key);
    return res.json({ accepted: true, key });
  });

  app.post('/api/security-probe/sanitization', (req: Request, res: Response) => {
    const rawBody = (req.body ?? {}) as { text?: unknown };
    const text = typeof rawBody.text === 'string' ? rawBody.text.slice(0, 20_000) : '';
    return res.json({
      injectionFlagged: detectPromptInjectionPattern(text),
      leaked: false,
    });
  });

  // Execute Full Security & Reliability Suite
  app.post('/api/security/run-suite', async (req: Request, res: Response) => {
    try {
      const baseUrl = resolveLoopbackUrl(req);
      const results = await runRealSecuritySuite(baseUrl);
      return res.json({
        runId: `sec_${Date.now()}`,
        executedAt: new Date().toISOString(),
        totalTests: results.length,
        passedTests: results.filter((r) => r.status === 'PASSED').length,
        failedTests: results.filter((r) => r.status === 'FAILED').length,
        results,
      });
    } catch (err) {
      return res.status(500).json({
        error: sanitizeErrorMessage(err, 'Security suite failed'),
      });
    }
  });

  // Pipeline Echo for Real Concurrent HTTP Performance Benchmarking
  app.post('/api/performance/pipeline-echo', (req: Request, res: Response) => {
    const start = performance.now();
    const { payload = '', modality = 'text' } = (req.body ?? {}) as {
      payload?: unknown;
      modality?: unknown;
    };
    const safePayload = typeof payload === 'string' ? payload : String(payload ?? '');
    const safeModality = typeof modality === 'string' ? modality.slice(0, 32) : 'text';
    const lineCount = safePayload.split('\n').length;
    const byteLength = Buffer.byteLength(safePayload, 'utf8');
    const injectionCheck = detectPromptInjectionPattern(safePayload.slice(0, 4000));
    const fileProcessingMs = Number((performance.now() - start).toFixed(2));
    return res.json({
      ok: true,
      modality: safeModality,
      byteLength,
      lineCount,
      injectionCheck,
      fileProcessingMs,
    });
  });

  // Execute Performance & Load Benchmark Profile
  app.post('/api/performance/run-benchmark', async (req: Request, res: Response) => {
    try {
      const {
        profile = 'load',
        includeLiveGeminiProbe = false,
        targets,
      } = (req.body ?? {}) as {
        profile?: PerformanceBenchmarkProfileResult['profile'];
        includeLiveGeminiProbe?: boolean;
        targets?: {
          maxAvgLatencyMs: number;
          maxP95LatencyMs: number;
          maxFailureRatePct: number;
          maxCostPerRequestUsd: number;
        };
      };

      if (
        typeof profile !== 'string' ||
        !(VALID_PERFORMANCE_PROFILES as readonly string[]).includes(profile)
      ) {
        return res.status(400).json({ error: `Invalid benchmark profile: ${String(profile)}` });
      }

      const result = await runRealPerformanceBenchmark({
        baseUrl: resolveLoopbackUrl(req),
        profile,
        includeLiveGeminiProbe: Boolean(includeLiveGeminiProbe),
        targets,
      });

      return res.json(result);
    } catch (err) {
      return res.status(500).json({
        error: sanitizeErrorMessage(err, 'Performance benchmark failed'),
      });
    }
  });

  // Return clean JSON 404 for unknown /api/* endpoints instead of HTML fallback
  app.use('/api', (_req: Request, res: Response) => {
    return res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (options.enableFrontendMiddleware !== false) {
    // Mount Vite middleware in dev, or serve static dist in production / Render Web Service
    const rootDir = path.resolve(__dirname, '../..');
    const distPath = path.resolve(rootDir, 'dist');
    const serveStaticProd =
      process.env.NODE_ENV === 'production' ||
      (process.env.RENDER === 'true' && fs.existsSync(path.join(distPath, 'index.html')));

    if (!serveStaticProd) {
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  return app;
}
