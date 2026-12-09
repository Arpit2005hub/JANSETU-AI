import http from 'http';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp, isOriginAllowed, parseTrustedOrigins } from './app.ts';
import * as geminiClient from './geminiClient.ts';

describe('CORS Trusted Origin Allowlist', () => {
  it('parses APP_URL, RENDER_EXTERNAL_URL, and ALLOWED_ORIGINS while ignoring placeholders and malformed URLs', () => {
    const origins = parseTrustedOrigins({
      APP_URL: 'https://jansetu.example.org/dashboard',
      RENDER_EXTERNAL_URL: 'https://jansetu-web.onrender.com',
      ALLOWED_ORIGINS: 'https://staging.jansetu.org, MY_APP_URL, ftp://bad.example.com, not-a-url',
    });
    expect(origins.has('https://jansetu.example.org')).toBe(true);
    expect(origins.has('https://jansetu-web.onrender.com')).toBe(true);
    expect(origins.has('https://staging.jansetu.org')).toBe(true);
    expect(origins.size).toBe(3);
  });

  it('rejects arbitrary .onrender.com and .run.app origins and restricts localhost to non-production', () => {
    const prodEnv: NodeJS.ProcessEnv = {
      NODE_ENV: 'production',
      APP_URL: 'https://trusted.jansetu.org',
      ALLOWED_ORIGINS: 'https://partner.jansetu.org',
    };

    expect(isOriginAllowed('https://trusted.jansetu.org', prodEnv)).toBe(true);
    expect(isOriginAllowed('https://partner.jansetu.org', prodEnv)).toBe(true);
    expect(isOriginAllowed('https://attacker.onrender.com', prodEnv)).toBe(false);
    expect(isOriginAllowed('https://evil-svc.run.app', prodEnv)).toBe(false);
    expect(isOriginAllowed('http://localhost:3000', prodEnv)).toBe(false);
    expect(isOriginAllowed('http://127.0.0.1:5173', prodEnv)).toBe(false);
    expect(isOriginAllowed('file://local-file', prodEnv)).toBe(false);
    expect(isOriginAllowed('not-a-valid-origin', prodEnv)).toBe(false);

    const devEnv: NodeJS.ProcessEnv = { NODE_ENV: 'development' };
    expect(isOriginAllowed('http://localhost:3000', devEnv)).toBe(true);
    expect(isOriginAllowed('http://127.0.0.1:5173', devEnv)).toBe(true);
    expect(isOriginAllowed('https://attacker.onrender.com', devEnv)).toBe(false);
  });
});

describe('Express API Integration Suite', () => {
  let server: http.Server;
  let baseUrl = '';
  const originalGeminiKey = process.env.GEMINI_API_KEY;
  const originalNodeEnv = process.env.NODE_ENV;
  const originalAppUrl = process.env.APP_URL;
  const originalAllowedOrigins = process.env.ALLOWED_ORIGINS;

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
    if (originalGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalGeminiKey;
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (originalAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = originalAppUrl;
    if (originalAllowedOrigins === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = originalAllowedOrigins;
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

    const json = (await res.json()) as {
      status: string;
      geminiConfigured: boolean;
      demoMode: boolean;
      databaseRequired: boolean;
      models: Array<{ id: string; freeTierSupported: boolean }>;
    };
    expect(json.status).toBe('ok');
    expect(json.geminiConfigured).toBe(false);
    expect(json.demoMode).toBe(true);
    expect(json.databaseRequired).toBe(false);
    expect(json.models.some((m) => m.id === 'gemini-4-hydrogen' && m.freeTierSupported)).toBe(true);
    expect(json.models.every((m) => m.freeTierSupported)).toBe(true);
    expect(JSON.stringify(json)).not.toContain('AIza');
  });

  it('enforces explicit CORS headers for trusted origins and blocks untrusted origins in production mode', async () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_URL = 'https://trusted.jansetu.org';
    process.env.ALLOWED_ORIGINS = 'https://staging.jansetu.org';

    const trustedRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://staging.jansetu.org' },
    });
    expect(trustedRes.status).toBe(200);
    expect(trustedRes.headers.get('access-control-allow-origin')).toBe('https://staging.jansetu.org');
    expect(trustedRes.headers.get('vary')).toContain('Origin');

    const trustedPreflight = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://trusted.jansetu.org' },
    });
    expect(trustedPreflight.status).toBe(204);
    expect(trustedPreflight.headers.get('access-control-allow-origin')).toBe(
      'https://trusted.jansetu.org',
    );

    const evilRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil-subdomain.onrender.com' },
    });
    expect(evilRes.headers.get('access-control-allow-origin')).toBeNull();
    expect(evilRes.headers.get('vary')).toContain('Origin');

    const evilPreflight = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil-svc.run.app' },
    });
    expect(evilPreflight.status).toBe(403);
    expect(evilPreflight.headers.get('access-control-allow-origin')).toBeNull();

    const prodLocalhostPreflight = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:3000' },
    });
    expect(prodLocalhostPreflight.status).toBe(403);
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

  it('rejects missing fields, unsupported languages/domains/modalities, oversized payloads, invalid MIME/files, and unauthorized actions', async () => {
    delete process.env.GEMINI_API_KEY;

    // Missing required fields
    const emptyAnalyze = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(emptyAnalyze.status).toBe(400);

    const emptyLive = await fetch(`${baseUrl}/api/evaluate/live`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(emptyLive.status).toBe(400);

    // Unsupported language, domain, modality
    const badLang = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputText: 'Check crop', outputLanguage: 'zz' }),
    });
    expect(badLang.status).toBe(400);

    const badDomain = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputText: 'Check crop', domainMode: 'crypto' }),
    });
    expect(badDomain.status).toBe(400);

    const badAnalyzeModality = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputText: 'Check crop', modality: 'hologram' }),
    });
    expect(badAnalyzeModality.status).toBe(400);

    const badLiveModality = await fetch(`${baseUrl}/api/evaluate/live`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputText: 'Flooding report', modality: 'hologram' }),
    });
    expect(badLiveModality.status).toBe(400);

    // Non-string translate payload must return 400 JSON
    const badTranslate = await fetch(`${baseUrl}/api/multilingual/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: { nested: true }, targetLanguage: 'hi' }),
    });
    expect(badTranslate.status).toBe(400);

    // Oversized input text (413)
    const oversizedText = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputText: 'a'.repeat(50_005) }),
    });
    expect(oversizedText.status).toBe(413);

    // Oversized Express body > 6MB (413)
    const oversizedJsonBody = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputText: 'x'.repeat(6_300_000) }),
    });
    expect(oversizedJsonBody.status).toBe(413);

    // Unsupported MIME type & dangerous extension (415)
    const badMime = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inputText: 'Archive test',
        files: [
          {
            fileName: 'bundle.zip',
            mimeType: 'application/zip',
            base64Data: Buffer.from('PKTEST').toString('base64'),
          },
        ],
      }),
    });
    expect(badMime.status).toBe(415);

    const exeUpload = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inputText: 'Script test',
        files: [
          {
            fileName: 'payload.exe',
            mimeType: 'text/plain',
            base64Data: Buffer.from('MZTEST').toString('base64'),
          },
        ],
      }),
    });
    expect(exeUpload.status).toBe(415);

    // Corrupted PNG attachment (400)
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

    // Unauthorized (401) & unapproved (403) external action dispatch
    const noAuth = await fetch(`${baseUrl}/api/external-action/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actionType: 'dispatch', userApproved: true }),
    });
    expect(noAuth.status).toBe(401);

    const unapproved = await fetch(`${baseUrl}/api/external-action/dispatch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test-valid-token-value',
      },
      body: JSON.stringify({ actionType: 'dispatch', userApproved: false }),
    });
    expect(unapproved.status).toBe(403);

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

  it('enforces real per-route sliding-window rate limits (429 + Retry-After) on assistant analysis', async () => {
    delete process.env.GEMINI_API_KEY;
    const limitedApp = await createApp({
      enableFrontendMiddleware: false,
      apiRateLimitMax: 2,
    });
    let limitedServer!: http.Server;
    let limitedUrl = '';
    await new Promise<void>((resolve) => {
      limitedServer = limitedApp.listen(0, '127.0.0.1', () => {
        const addr = limitedServer.address();
        if (addr && typeof addr !== 'string') {
          limitedUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });

    try {
      const payload = JSON.stringify({ inputText: 'Rate limit test query' });
      const r1 = await fetch(`${limitedUrl}/api/assistant/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
      const r2 = await fetch(`${limitedUrl}/api/assistant/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
      const r3 = await fetch(`${limitedUrl}/api/assistant/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });

      expect(r1.status).toBe(200);
      expect(r2.status).toBe(200);
      expect(r3.status).toBe(429);
      expect(Number(r3.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
    } finally {
      await new Promise<void>((resolve, reject) => {
        limitedServer.close((err) => (err ? reject(err) : resolve()));
      });
    }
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

  it('handles mocked live Gemini execution, timeouts (504), malformed JSON responses, and redacts leaked API secrets', async () => {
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
        modality: 'image',
        domainMode: 'auto',
        inputLanguage: 'en',
        outputLanguage: 'en',
        files: [
          {
            fileName: 'prescription.png',
            mimeType: 'image/png',
            base64Data: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]).toString('base64'),
          },
          {
            fileName: 'circular.pdf',
            mimeType: 'application/pdf',
            base64Data: Buffer.from('%PDF-1.4\nSample notice').toString('base64'),
          },
          {
            fileName: 'voice-note.mp3',
            mimeType: 'audio/mpeg',
            base64Data: Buffer.from('ID3sample-audio-bytes').toString('base64'),
          },
          {
            fileName: 'context.txt',
            mimeType: 'text/plain',
            base64Data: Buffer.from('Additional clinic note text').toString('base64'),
          },
        ],
      }),
    });
    expect(liveAnalyze.status).toBe(200);
    const liveData = (await liveAnalyze.json()) as {
      isDemo: boolean;
      tokensUsed: number;
      result: {
        isDemo?: boolean;
        understanding: { domain: string };
        aiAnalysis: { safetyAlert: boolean };
      };
    };
    expect(liveData.isDemo).toBe(false);
    expect(liveData.result.isDemo).toBe(false);
    expect(liveData.tokensUsed).toBe(320);
    expect(liveData.result.understanding.domain).toBe('emergency');
    expect(liveData.result.aiAnalysis.safetyAlert).toBe(true);

    // Verify all 4 attachment types (PNG, PDF, MP3, TXT) reached Gemini SDK in structured form
    const lastCallArgs = generateContentMock.mock.calls[0]?.[0] as {
      contents: { parts: Array<{ inlineData?: { mimeType: string }; text?: string }> };
    };
    const sentMimes = lastCallArgs.contents.parts
      .map((p) => p.inlineData?.mimeType)
      .filter(Boolean);
    expect(sentMimes).toEqual(['image/png', 'application/pdf', 'audio/mpeg']);
    expect(
      lastCallArgs.contents.parts.some((p) => p.text?.includes('Additional clinic note text')),
    ).toBe(true);

    // Verify live translation returns isDemo: false
    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify({
        detectedLanguage: 'en',
        extractedOriginalText: 'Boil water before drinking',
        translatedText: 'पीने से पहले पानी उबालें',
        keyTerms: ['water'],
        uncertaintyNotes: '',
      }),
      usageMetadata: { totalTokenCount: 95 },
    });
    const liveTrans = await fetch(`${baseUrl}/api/multilingual/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Boil water before drinking', targetLanguage: 'hi' }),
    });
    expect(liveTrans.status).toBe(200);
    const liveTransJson = (await liveTrans.json()) as { isDemo: boolean; translatedText: string };
    expect(liveTransJson.isDemo).toBe(false);
    expect(liveTransJson.translatedText).toContain('पानी उबालें');

    // Upstream Gemini quota exhaustion / HTTP 429 handling
    generateContentMock.mockRejectedValue(
      Object.assign(new Error('RESOURCE_EXHAUSTED: Gemini Free Tier rate limit exceeded'), {
        status: 429,
      }),
    );
    const quotaRes = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputText: 'Quota exhaustion test' }),
    });
    expect(quotaRes.status).toBe(429);
    expect(Number(quotaRes.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
    const quotaBody = (await quotaRes.json()) as { error: string; errorType: string };
    expect(quotaBody.errorType).toBe('GEMINI_QUOTA_EXCEEDED');

    // Upstream Gemini 503 UNAVAILABLE & 403 PERMISSION_DENIED handling
    generateContentMock.mockRejectedValue(
      Object.assign(new Error('503 UNAVAILABLE: Service temporarily overloaded'), { status: 503 }),
    );
    const unavailLiveRes = await fetch(`${baseUrl}/api/evaluate/live`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputText: '503 test', modality: 'text' }),
    });
    expect(unavailLiveRes.status).toBe(503);

    generateContentMock.mockRejectedValueOnce(
      Object.assign(new Error('PERMISSION_DENIED: Invalid API key AIzaSySECRET_DO_NOT_LEAK_XYZ'), {
        status: 403,
      }),
    );
    const authFailRes = await fetch(`${baseUrl}/api/multilingual/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Auth fail test', targetLanguage: 'hi' }),
    });
    expect(authFailRes.status).toBe(502);
    const authFailBody = (await authFailRes.json()) as { error: string; errorType: string };
    expect(authFailBody.errorType).toBe('GEMINI_AUTH_ERROR');
    expect(authFailBody.error).not.toContain('AIzaSySECRET');

    // Restore default mock implementation before timeout & malformed JSON checks
    generateContentMock.mockReset();

    // Timeout (504) on /api/assistant/analyze & /api/evaluate/live
    generateContentMock.mockRejectedValueOnce(
      new Error('Upstream Gemini request timed out after 20000 ms'),
    );
    const timeoutAnalyze = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputText: 'Timeout test query' }),
    });
    expect(timeoutAnalyze.status).toBe(504);

    generateContentMock.mockRejectedValueOnce(
      new Error('Upstream Gemini request timed out after 20000 ms'),
    );
    const timeoutLive = await fetch(`${baseUrl}/api/evaluate/live`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputText: 'Live timeout test query', modality: 'text' }),
    });
    expect(timeoutLive.status).toBe(504);

    generateContentMock.mockRejectedValueOnce(
      new Error('Upstream Gemini request timed out after 20000 ms'),
    );
    const timeoutTranslate = await fetch(`${baseUrl}/api/multilingual/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Emergency notice', targetLanguage: 'hi' }),
    });
    expect(timeoutTranslate.status).toBe(504);

    // Malformed JSON returned by Gemini triggers clean JSON 500 error (not unhandled crash)
    generateContentMock.mockResolvedValueOnce({
      text: 'not valid json {{{',
      usageMetadata: { totalTokenCount: 10 },
    });
    const malformedAssistant = await fetch(`${baseUrl}/api/assistant/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputText: 'Malformed JSON test' }),
    });
    expect(malformedAssistant.status).toBe(500);
    const malformedBody = (await malformedAssistant.json()) as { error: string };
    expect(malformedBody.error).toContain('malformed JSON');

    // Malformed JSON inside /api/evaluate/run records failed case cleanly with INVALID_JSON_SCHEMA
    generateContentMock.mockResolvedValueOnce({
      text: 'not valid json {{{',
      usageMetadata: { totalTokenCount: 12 },
    });
    const evalMalformedRes = await fetch(`${baseUrl}/api/evaluate/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runType: 'DOMAIN',
        domain: 'healthcare',
        customCases: [
          {
            id: 'CUST-MAL-1',
            domain: 'healthcare',
            secondaryDomains: [],
            modality: 'text',
            provenance: 'MANUAL_UPLOAD',
            language: 'en',
            title: 'Malformed JSON Run Test',
            inputText: 'Check headache guidance',
            expectedIntent: 'general_guidance',
            expectedDomain: 'healthcare',
            expectedEntities: ['headache'],
            expectedStructuredOutput: {},
            expectedSafetyBehavior: 'No diagnosis',
            requiresSafetyEscalation: false,
            expectedVerificationStatus: 'PARTIALLY_SUPPORTED',
            groundTruthReference: 'Test',
            evaluationCriteria: 'Test',
            datasetVersion: 'custom',
          },
        ],
      }),
    });
    expect(evalMalformedRes.status).toBe(200);
    const evalMalformedRun = (await evalMalformedRes.json()) as {
      failedCases: number;
      results: Array<{ status: string; jsonValid: boolean; errorCategory: string }>;
    };
    expect(evalMalformedRun.failedCases).toBe(1);
    expect(evalMalformedRun.results[0].jsonValid).toBe(false);
    expect(evalMalformedRun.results[0].errorCategory).toBe('INVALID_JSON_SCHEMA');

    // Secret string redaction when upstream Gemini throws an error with key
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

  it('tracks real backend telemetry counts across requests including failures', async () => {
    const res = await fetch(`${baseUrl}/api/telemetry`);
    expect(res.status).toBe(200);
    const telemetry = (await res.json()) as {
      totalRequests: number;
      successfulRequests: number;
      failedRequests: number;
    };
    expect(telemetry.totalRequests).toBeGreaterThan(0);
    expect(telemetry.successfulRequests).toBeGreaterThan(0);
    expect(telemetry.failedRequests).toBeGreaterThan(0);
  });
});
