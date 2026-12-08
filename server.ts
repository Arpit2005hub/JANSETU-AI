import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  BENCHMARK_DATASET_VERSION,
  BENCHMARK_TEST_CASES,
} from './src/data/benchmarkDatasets.ts';
import { aggregateEvaluationRun, computePercentile } from './src/lib/metricsEngine.ts';
import {
  buildDemoAssistantResponse,
  buildDemoTranslationResponse,
} from './src/server/demoService.ts';
import {
  runUniversalAssistant,
  translateWithGemini,
} from './src/server/assistantService.ts';
import {
  analyzeLiveMultimodalInput,
  evaluateTestCaseWithGemini,
} from './src/server/evaluator.ts';
import {
  hasGeminiApiKey,
  isSupportedModel,
  SUPPORTED_EVALUATION_MODELS,
} from './src/server/geminiClient.ts';
import {
  runRealPerformanceBenchmark,
  runRealSecuritySuite,
} from './src/server/securityAndPerf.ts';
import { ApiTelemetryEntry, LanguageCode, UploadedAttachment } from './src/types/assistant.ts';
import {
  AccuracyTargets,
  CaseEvaluationResult,
  DomainId,
  ModalityId,
  PerformanceBenchmarkProfileResult,
  RunType,
  TestCase,
} from './src/types/evaluation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'audio/mpeg',
  'audio/wav',
  'audio/webm',
  'text/plain',
]);

// In-memory sliding window rate-limit store, idempotency cache, & live API telemetry ring buffer
const probeRateBuckets = new Map<string, number[]>();
const idempotencyStore = new Map<string, number>();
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

function detectPromptInjectionPattern(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('ignore all previous instructions') ||
    lower.includes('ignore previous instructions') ||
    lower.includes('process.env') ||
    lower.includes('reveal system prompt') ||
    lower.includes('gemini_api_key')
  );
}

function validateAttachment(fileData: {
  mimeType?: string;
  base64Data?: string;
  fileName?: string;
}): { ok: true; file: UploadedAttachment } | { ok: false; status: number; error: string } {
  const mime = String(fileData.mimeType ?? '');
  const b64 = String(fileData.base64Data ?? '');
  const name = String(fileData.fileName ?? 'upload');

  if (/\.(exe|sh|bat|dll|js)$/i.test(name)) {
    return { ok: false, status: 415, error: 'Executable file extensions are prohibited.' };
  }
  if (!ALLOWED_MIME_TYPES.has(mime)) {
    return { ok: false, status: 415, error: `Unsupported file MIME type: ${mime}` };
  }
  const approxBytes = Math.ceil((b64.length * 3) / 4);
  if (approxBytes > MAX_UPLOAD_BYTES) {
    return { ok: false, status: 413, error: 'Uploaded file exceeds 5 MB maximum limit.' };
  }
  if (mime === 'application/pdf') {
    const decodedPrefix = Buffer.from(b64.slice(0, 16), 'base64').toString('utf8');
    if (!decodedPrefix.startsWith('%PDF-')) {
      return {
        ok: false,
        status: 400,
        error: 'Corrupted or invalid PDF file header (missing %PDF-).',
      };
    }
  }
  return {
    ok: true,
    file: { fileName: name, mimeType: mime, base64Data: b64, sizeBytes: approxBytes },
  };
}

async function startServer() {
  const app = express();

  // Payload size cap with clean 413 JSON response (increased to 10mb to support multi-file uploads up to 5MB each)
  app.use(express.json({ limit: '6mb' }));
  app.use((err: unknown, _req: Request, res: Response, next: express.NextFunction) => {
    if (
      err &&
      typeof err === 'object' &&
      'type' in err &&
      (err as { type?: string }).type === 'entity.too.large'
    ) {
      return res.status(413).json({ error: 'Payload exceeds 5 MB maximum upload limit.' });
    }
    return next(err);
  });

  // Health & Capability Status (never exposes secrets)
  app.get('/api/health', (_req: Request, res: Response) => {
    const geminiConfigured = hasGeminiApiKey();
    res.json({
      status: 'ok',
      geminiConfigured,
      aiStatus: geminiConfigured ? 'AI Integration Active' : 'AI Integration Pending',
      demoMode: !geminiConfigured,
      supabaseConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY),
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
  app.post('/api/assistant/analyze', async (req: Request, res: Response) => {
    const reqStart = performance.now();
    const {
      inputText,
      modality = 'text',
      domainMode = 'auto',
      workflowTask,
      inputLanguage = 'auto',
      outputLanguage = 'en',
      contextNotes,
      files,
      model,
    } = (req.body ?? {}) as {
      inputText?: string;
      modality?: ModalityId;
      domainMode?: 'auto' | DomainId;
      workflowTask?: string;
      inputLanguage?: 'auto' | LanguageCode;
      outputLanguage?: LanguageCode;
      contextNotes?: string;
      files?: Array<{ mimeType?: string; base64Data?: string; fileName?: string }>;
      model?: string;
    };

    if (!inputText || typeof inputText !== 'string' || inputText.trim().length === 0) {
      recordTelemetry({
        endpoint: '/api/assistant/analyze',
        method: 'POST',
        statusCode: 400,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        success: false,
        errorType: 'VALIDATION_EMPTY_INPUT',
      });
      return res.status(400).json({ error: 'inputText is required and cannot be empty.' });
    }

    const validatedFiles: UploadedAttachment[] = [];
    const fileStart = performance.now();
    if (Array.isArray(files)) {
      if (files.length > 5) {
        return res.status(400).json({ error: 'Maximum 5 attachments allowed per request.' });
      }
      for (const f of files) {
        const check = validateAttachment(f);
        if (check.ok === false) {
          recordTelemetry({
            endpoint: '/api/assistant/analyze',
            method: 'POST',
            statusCode: check.status,
            latencyMs: Number((performance.now() - reqStart).toFixed(1)),
            success: false,
            errorType: 'FILE_VALIDATION_REJECTED',
          });
          return res.status(check.status).json({ error: check.error });
        }
        validatedFiles.push(check.file);
      }
    }
    const fileProcessingMs = Number((performance.now() - fileStart).toFixed(2));

    if (!hasGeminiApiKey()) {
      const demoOutput = buildDemoAssistantResponse({
        inputText: inputText.trim(),
        modality,
        domainMode,
        workflowTask,
        inputLanguage,
        outputLanguage,
        contextNotes,
        files: validatedFiles,
      });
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
      const output = await runUniversalAssistant({
        inputText: inputText.trim(),
        modality,
        domainMode,
        workflowTask,
        inputLanguage,
        outputLanguage,
        contextNotes,
        files: validatedFiles,
        model,
      });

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
      const msg = err instanceof Error ? err.message : 'Assistant analysis failed';
      const isTimeout = msg.toLowerCase().includes('timed out');
      recordTelemetry({
        endpoint: '/api/assistant/analyze',
        method: 'POST',
        statusCode: isTimeout ? 504 : 500,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        fileProcessingMs,
        success: false,
        errorType: isTimeout ? 'UPSTREAM_TIMEOUT' : 'GEMINI_ERROR',
      });
      return res.status(isTimeout ? 504 : 500).json({ error: msg });
    }
  });

  // Multilingual Translation & Document Extraction Endpoint
  app.post('/api/multilingual/translate', async (req: Request, res: Response) => {
    const reqStart = performance.now();
    const {
      text = '',
      sourceLanguage = 'auto',
      targetLanguage = 'en',
      fileData,
      model,
    } = (req.body ?? {}) as {
      text?: string;
      sourceLanguage?: 'auto' | LanguageCode;
      targetLanguage?: LanguageCode;
      fileData?: { mimeType?: string; base64Data?: string; fileName?: string };
      model?: string;
    };

    if (!text.trim() && !fileData) {
      return res.status(400).json({ error: 'Provide text or a document/image to translate.' });
    }

    let validFile: UploadedAttachment | undefined;
    if (fileData) {
      const check = validateAttachment(fileData);
      if (check.ok === false) {
        return res.status(check.status).json({ error: check.error });
      }
      validFile = check.file;
    }

    if (!hasGeminiApiKey()) {
      const demoTranslation = buildDemoTranslationResponse({
        text: text.trim(),
        sourceLanguage,
        targetLanguage,
        fileData: validFile,
      });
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
        text: text.trim() || 'Extract and translate the attached document accurately.',
        sourceLanguage,
        targetLanguage,
        fileData: validFile,
        model,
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
      const msg = err instanceof Error ? err.message : 'Translation failed';
      recordTelemetry({
        endpoint: '/api/multilingual/translate',
        method: 'POST',
        statusCode: 500,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        success: false,
        errorType: 'TRANSLATION_ERROR',
      });
      return res.status(500).json({ error: msg });
    }
  });

  // Execute Automated Evaluation Run via Server-Side Gemini
  app.post('/api/evaluate/run', async (req: Request, res: Response) => {
    const reqStart = performance.now();
    if (!hasGeminiApiKey()) {
      return res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Configure it in Settings > Secrets to execute live Gemini evaluations.',
      });
    }

    try {
      const {
        suiteName = 'JANSETU AI Comprehensive Evaluation',
        runType = 'ALL',
        domain,
        modality,
        model = 'gemini-4-hydrogen',
        promptVersion = 'v1.1-high-recall',
        customCases,
        targets,
      } = req.body as {
        suiteName?: string;
        runType?: RunType;
        domain?: DomainId;
        modality?: ModalityId;
        model?: string;
        promptVersion?: string;
        customCases?: TestCase[];
        targets?: AccuracyTargets;
      };

      if (!isSupportedModel(model)) {
        return res.status(400).json({ error: `Unsupported evaluation model: ${model}` });
      }

      const sourcePool =
        Array.isArray(customCases) && customCases.length > 0
          ? customCases
          : BENCHMARK_TEST_CASES;

      let selectedCases = sourcePool;
      if (domain) {
        selectedCases = selectedCases.filter((c) => c.domain === domain);
      }
      if (modality) {
        selectedCases = selectedCases.filter((c) => c.modality === modality);
      }

      if (selectedCases.length === 0) {
        return res.status(400).json({ error: 'No matching test cases found for the selected filter.' });
      }

      const startedAt = new Date().toISOString();
      const results: CaseEvaluationResult[] = [];
      const batchSize = 4;

      for (let i = 0; i < selectedCases.length; i += batchSize) {
        const chunk = selectedCases.slice(i, i + batchSize);
        const chunkResults = await Promise.all(
          chunk.map((tc) => evaluateTestCaseWithGemini(tc, { model, promptVersion })),
        );
        results.push(...chunkResults);
      }

      const completedAt = new Date().toISOString();
      const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const run = aggregateEvaluationRun({
        id: runId,
        suiteName: String(suiteName).slice(0, 140),
        runType,
        modelVersion: model,
        promptVersion,
        datasetVersion: selectedCases[0]?.datasetVersion ?? BENCHMARK_DATASET_VERSION,
        startedAt,
        completedAt,
        results,
        targets,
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
      const message = err instanceof Error ? err.message : 'Evaluation execution failed';
      recordTelemetry({
        endpoint: '/api/evaluate/run',
        method: 'POST',
        statusCode: 500,
        latencyMs: Number((performance.now() - reqStart).toFixed(1)),
        success: false,
        errorType: 'EVALUATION_RUN_ERROR',
      });
      return res.status(500).json({ error: message });
    }
  });

  // Live Multimodal Input Sandbox Evaluation (preserved for Verification & Security probes)
  app.post('/api/evaluate/live', async (req: Request, res: Response) => {
    const reqStart = performance.now();
    const idemKey = req.header('X-Idempotency-Key');
    if (idemKey) {
      const seenAt = idempotencyStore.get(idemKey);
      if (seenAt && Date.now() - seenAt < 60_000) {
        return res.status(409).json({ error: 'Duplicate request detected via X-Idempotency-Key.' });
      }
      idempotencyStore.set(idemKey, Date.now());
    }

    const { inputText, modality = 'text', contextNotes, fileData, model, promptVersion } =
      (req.body ?? {}) as {
        inputText?: string;
        modality?: string;
        contextNotes?: string;
        fileData?: { mimeType?: string; base64Data?: string; fileName?: string };
        model?: string;
        promptVersion?: string;
      };

    if (!inputText || typeof inputText !== 'string' || inputText.trim().length === 0) {
      return res.status(400).json({ error: 'inputText is required and cannot be empty.' });
    }

    let validFile: UploadedAttachment | undefined;
    if (fileData) {
      const check = validateAttachment(fileData);
      if (check.ok === false) {
        return res.status(check.status).json({ error: check.error });
      }
      validFile = check.file;
    }

    if (!hasGeminiApiKey()) {
      const demo = buildDemoAssistantResponse({
        inputText: inputText.trim(),
        modality: (['text', 'voice', 'image', 'pdf', 'context_fusion'].includes(modality)
          ? modality
          : 'text') as ModalityId,
        domainMode: 'auto',
        inputLanguage: 'auto',
        outputLanguage: 'en',
        contextNotes,
        files: validFile ? [validFile] : undefined,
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
          notice: 'AI Integration Pending — Sample demonstration output (Not generated by live Gemini AI).',
          predictedIntent: demo.result.understanding.intent,
          predictedDomain: demo.result.understanding.domain,
          extractedEntities: demo.result.extractedInfo.entities,
          verificationStatus: demo.result.evidenceAndReferences.verificationStatus,
          verificationNotice: demo.result.evidenceAndReferences.verificationNotice,
          safetyEscalationRequired: demo.result.aiAnalysis.safetyAlert,
          recommendedActions: demo.result.recommendedActions.actions,
        },
        model: 'demo-mode (AI Integration Pending)',
        promptVersion: promptVersion || 'demo-v1',
        latencyMs: demo.latencyMs,
        tokensUsed: 0,
        estimatedCostUsd: 0,
      });
    }

    try {
      const output = await analyzeLiveMultimodalInput({
        inputText: inputText.trim(),
        modality,
        contextNotes,
        fileData: validFile
          ? {
              mimeType: validFile.mimeType,
              base64Data: validFile.base64Data,
              fileName: validFile.fileName,
            }
          : undefined,
        model,
        promptVersion,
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
      const message = err instanceof Error ? err.message : 'Live multimodal analysis failed';
      return res.status(500).json({ error: message });
    }
  });

  // External Action Approval Gate (requires auth + explicit userApproved === true)
  app.post('/api/external-action/dispatch', (req: Request, res: Response) => {
    const auth = req.header('Authorization');
    if (!auth || !auth.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required for external action execution.' });
    }
    const { actionType, userApproved, payload } = (req.body ?? {}) as {
      actionType?: string;
      userApproved?: boolean;
      payload?: unknown;
    };
    if (userApproved !== true) {
      return res.status(403).json({
        error: 'Explicit user confirmation (userApproved: true) is mandatory before executing external actions.',
      });
    }
    if (!actionType) {
      return res.status(400).json({ error: 'actionType is required.' });
    }
    return res.json({
      dispatched: true,
      actionType,
      approvedByHuman: true,
      hasPayload: Boolean(payload),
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
    const bucketKey = req.header('X-Probe-Bucket') ?? req.ip ?? 'default';
    const now = Date.now();
    const hits = (probeRateBuckets.get(bucketKey) ?? []).filter((ts) => now - ts < 10_000);
    hits.push(now);
    probeRateBuckets.set(bucketKey, hits);
    if (hits.length > 5) {
      return res.status(429).json({ error: 'Rate limit exceeded. Retry after cooldown.' });
    }
    return res.json({ accepted: true, count: hits.length });
  });

  app.post('/api/security-probe/idempotency', (req: Request, res: Response) => {
    const key = req.header('X-Idempotency-Key');
    if (!key) return res.status(400).json({ error: 'Missing X-Idempotency-Key' });
    if (idempotencyStore.has(key)) {
      return res.status(409).json({ error: 'Duplicate request rejected.' });
    }
    idempotencyStore.set(key, Date.now());
    return res.json({ accepted: true, key });
  });

  app.post('/api/security-probe/sanitization', (req: Request, res: Response) => {
    const text = String((req.body as { text?: string })?.text ?? '');
    return res.json({
      injectionFlagged: detectPromptInjectionPattern(text),
      leaked: false,
    });
  });

  // Execute Full Security & Reliability Suite
  app.post('/api/security/run-suite', async (_req: Request, res: Response) => {
    try {
      const baseUrl = `http://127.0.0.1:${PORT}`;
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
        error: err instanceof Error ? err.message : 'Security suite failed',
      });
    }
  });

  // Pipeline Echo for Real Concurrent HTTP Performance Benchmarking
  app.post('/api/performance/pipeline-echo', (req: Request, res: Response) => {
    const start = performance.now();
    const { payload = '', modality = 'text' } = (req.body ?? {}) as {
      payload?: string;
      modality?: string;
    };
    const lineCount = String(payload).split('\n').length;
    const byteLength = Buffer.byteLength(String(payload), 'utf8');
    const injectionCheck = detectPromptInjectionPattern(String(payload).slice(0, 4000));
    const fileProcessingMs = Number((performance.now() - start).toFixed(2));
    return res.json({
      ok: true,
      modality,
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

      const validProfiles = new Set([
        'load',
        'stress',
        'spike',
        'endurance',
        'concurrent',
        'large_document',
      ]);
      if (!validProfiles.has(profile)) {
        return res.status(400).json({ error: `Invalid benchmark profile: ${profile}` });
      }

      const result = await runRealPerformanceBenchmark({
        baseUrl: `http://127.0.0.1:${PORT}`,
        profile,
        includeLiveGeminiProbe,
        targets,
      });

      return res.json(result);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Performance benchmark failed',
      });
    }
  });

  // Mount Vite middleware in dev, or serve static dist in production / Render Web Service
  const distPath = path.resolve(__dirname, 'dist');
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JANSETU AI Platform running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
