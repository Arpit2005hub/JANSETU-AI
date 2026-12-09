import http from 'http';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.ts';
import * as geminiClient from './geminiClient.ts';

describe('Express API Integration Suite', () => {
  let server: http.Server;
  let baseUrl = '';
  const originalGeminiKey = process.env.GEMINI_API_KEY;

  beforeAll(async () => {
    delete process.env.GEMINI_API_KEY;
    const app = await createApp({
      enableFrontendMiddleware: false,
      getLoopbackBaseUrl: () => baseUrl,
    });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr !== 'string') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalGeminiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalGeminiKey;
    }
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('starts cleanly without GEMINI_API_KEY and serves security headers & health diagnostics', async () => {
    delete process.env.GEMINI_API_KEY;
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('x-powered-by')).toBeNull();

    const json = (await res.json()) as Record<string, unknown>;
    expect(json.status).toBe('ok');
    expect(json.geminiConfigured).toBe(false);
    expect(json.demoMode).toBe(true);
    expect(json.databaseRequired).toBe(false);
    expect(JSON.stringify(json)).not.toContain('AIza');
  });

  it('serves clearly labelled Demo Mode responses for assistant, multilingual, and live sandbox without API key', async () => {
    delete process.env.GEMINI_API_KEY;

    const analyzeRes = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inputText: 'Meri gehu ki fasal par peele daag pad rahe hain',
        modality: 'text',
        domainMode: 'auto',
        inputLanguage: 'hinglish',
        outputLanguage: 'en',
      }),
    });
    expect(analyzeRes.status).toBe(200);
    const analyzeData = (await analyzeRes.json()) as {
      isDemo: boolean;
      result: { understanding: { domain: string }; evidenceAndReferences: { verificationStatus: string } };
    };
    expect(analyzeData.isDemo).toBe(true);
    expect(analyzeData.result.understanding.domain).toBe('agriculture');
    expect(analyzeData.result.evidenceAndReferences.verificationStatus).toBe('UNVERIFIED');

    const transRes = await fetch(`${baseUrl}/api/multilingual/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: 'Emergency evacuation advisory near river',
        sourceLanguage: 'en',
        targetLanguage: 'hi',
      }),
    });
    expect(transRes.status).toBe(200);
    const transJson = (await transRes.json()) as { isDemo: boolean; translatedText: string };
    expect(transJson.isDemo).toBe(true);
    expect(transJson.translatedText).toContain('डेमो मोड');
    expect(transJson.translatedText).toContain('Demo Preview');

    const liveRes = await fetch(`${baseUrl}/api/evaluate/live`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inputText: 'Road closed due to flooding',
        modality: 'text',
      }),
    });
    expect(liveRes.status).toBe(200);
    const liveJson = (await liveRes.json()) as { isDemo: boolean; structuredOutput: { mode: string } };
    expect(liveJson.isDemo).toBe(true);
    expect(liveJson.structuredOutput.mode).toBe('DEMO_MODE_SAMPLE');

    const evalRunRes = await fetch(`${baseUrl}/api/evaluate/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ runType: 'ALL' }),
    });
    expect(evalRunRes.status).toBe(503);
  });

  it('rejects malformed payloads, bad files, unauthorized actions, and unknown /api/* routes cleanly with JSON', async () => {
    delete process.env.GEMINI_API_KEY;

    // Non-string translate payload must return 400 JSON (not 500 TypeError)
    const badTranslate = await fetch(`${baseUrl}/api/multilingual/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: { nested: true }, targetLanguage: 'hi' }),
    });
    expect(badTranslate.status).toBe(400);

    // Corrupted PNG attachment must return 400
    const badFile = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inputText: 'Check crop photo',
        files: [
          {
            fileName: 'fake.png',
            mimeType: 'image/png',
            base64Data: Buffer.from('FAKEPNGDATA').toString('base64'),
          },
        ],
      }),
    });
    expect(badFile.status).toBe(400);

    // Unknown API route returns JSON 404 instead of SPA HTML
    const notFound = await fetch(`${baseUrl}/api/non-existent-endpoint`);
    expect(notFound.status).toBe(404);
    expect(notFound.headers.get('content-type')).toContain('application/json');

    // Malformed JSON syntax returns 400 JSON
    const malformed = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"inputText": ',
    });
    expect(malformed.status).toBe(400);
  });

  it('passes all 12 real automated security & reliability probes via /api/security/run-suite', async () => {
    delete process.env.GEMINI_API_KEY;
    const res = await fetch(`${baseUrl}/api/security/run-suite`, { method: 'POST' });
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      totalTests: number;
      passedTests: number;
      failedTests: number;
      results: Array<{ id: string; status: string; actualOutcome: string }>;
    };
    expect(data.totalTests).toBe(12);
    expect(data.failedTests).toBe(0);
    expect(data.passedTests).toBe(12);
  });

  it('executes mocked live Gemini assistant analysis & evaluation run without exposing API secrets on failure', async () => {
    process.env.GEMINI_API_KEY = 'test-fake-gemini-key-not-real';

    const generateContentMock = vi.fn().mockImplementation(async () => ({
      text: JSON.stringify({
        detectedLanguage: 'en',
        intent: 'emergency_cardiac_triage',
        domain: 'emergency',
        secondaryDomains: ['healthcare'],
        understandingSummary: 'Detected acute chest pain emergency.',
        entities: ['chest pain', 'ambulance'],
        dates: [],
        keyFacts: ['Severe chest tightness reported'],
        missingInformation: ['Exact patient GPS address'],
        responseText: 'Immediate emergency escalation required. Call 108 or 112 right away.',
        translatedOutput: 'Immediate emergency escalation required. Call 108 or 112 right away.',
        originalLanguageText: 'Patient has severe chest pain and difficulty breathing',
        domainGuidanceNote: 'Not a medical diagnosis. Contact emergency services immediately.',
        safetyAlert: true,
        verificationStatus: 'VERIFIED_SOURCE',
        verificationNotice: 'Cross-checked against emergency dispatch protocol (108/112).',
        evidenceSources: ['National Emergency 112 Protocol'],
        conflictingClaims: [],
        confidenceLevel: 'HIGH',
        uncertaintyNotes: [],
        limitations: [],
        recommendedActions: ['Dial 108 or 112 immediately'],
        nextSteps: ['Share location with dispatcher'],
      }),
      usageMetadata: { totalTokenCount: 320 },
    }));

    vi.spyOn(geminiClient, 'getGeminiClient').mockReturnValue({
      models: { generateContent: generateContentMock },
    } as unknown as ReturnType<typeof geminiClient.getGeminiClient>);

    const liveAnalyze = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inputText: 'Patient has severe chest pain and difficulty breathing',
        modality: 'text',
        domainMode: 'auto',
        inputLanguage: 'en',
        outputLanguage: 'en',
      }),
    });
    expect(liveAnalyze.status).toBe(200);
    const liveData = (await liveAnalyze.json()) as {
      tokensUsed: number;
      result: {
        understanding: { domain: string };
        aiAnalysis: { safetyAlert: boolean };
      };
    };
    expect(liveData.tokensUsed).toBe(320);
    expect(liveData.result.understanding.domain).toBe('emergency');
    expect(liveData.result.aiAnalysis.safetyAlert).toBe(true);

    // Now test error redaction when upstream Gemini fails with secret string in error
    generateContentMock.mockRejectedValueOnce(
      new Error('Upstream rejected key AIzaSyFAKE_SECRET_DO_NOT_LEAK_12345 at client.ts:10'),
    );
    const failedAnalyze = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inputText: 'Check weather forecast',
        modality: 'text',
      }),
    });
    expect(failedAnalyze.status).toBe(500);
    const errJson = (await failedAnalyze.json()) as { error: string };
    expect(errJson.error).not.toContain('AIzaSyFAKE');
    expect(errJson.error).toContain('[REDACTED_KEY]');
  });

  it('tracks real backend telemetry counts across requests', async () => {
    const res = await fetch(`${baseUrl}/api/telemetry`);
    expect(res.status).toBe(200);
    const telemetry = (await res.json()) as {
      totalRequests: number;
      successfulRequests: number;
    };
    expect(telemetry.totalRequests).toBeGreaterThan(0);
    expect(telemetry.successfulRequests).toBeGreaterThan(0);
  });
});
