import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildAttachmentPart,
  callGeminiWithReliability,
  classifyGeminiError,
  getGeminiClient,
  hasGeminiApiKey,
  isSupportedModel,
  SUPPORTED_EVALUATION_MODELS,
} from './geminiClient.ts';

describe('geminiClient backend SDK & reliability suite', () => {
  const originalKey = process.env.GEMINI_API_KEY;

  afterEach(() => {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    vi.restoreAllMocks();
  });

  it('detects GEMINI_API_KEY cleanly and rejects placeholder or missing values', () => {
    delete process.env.GEMINI_API_KEY;
    expect(hasGeminiApiKey()).toBe(false);
    expect(() => getGeminiClient()).toThrow(/GEMINI_API_KEY is not configured/);

    process.env.GEMINI_API_KEY = 'MY_GEMINI_API_KEY';
    expect(hasGeminiApiKey()).toBe(false);

    process.env.GEMINI_API_KEY = 'test-backend-only-key-value';
    expect(hasGeminiApiKey()).toBe(true);
    const client = getGeminiClient();
    expect(client).toBeTruthy();
  });

  it('allows only verified Free Tier models and rejects deprecated or paid-only models', () => {
    expect(SUPPORTED_EVALUATION_MODELS.every((m) => m.freeTierSupported)).toBe(true);
    expect(isSupportedModel('gemini-4-hydrogen')).toBe(true);
    expect(isSupportedModel('gemini-3.1-flash-lite')).toBe(true);

    expect(isSupportedModel('gemini-1.5-flash')).toBe(false);
    expect(isSupportedModel('gemini-2.0-flash')).toBe(false);
    expect(isSupportedModel('gemini-4-carbon')).toBe(false);
    expect(isSupportedModel('gemini-4-neon')).toBe(false);
  });

  it('classifies HTTP 429 quota exhaustion, auth rejection, model 404, 503 unavailable, 400, and timeout errors accurately', () => {
    const quotaErr = classifyGeminiError(
      Object.assign(new Error('RESOURCE_EXHAUSTED: Quota exceeded for requests per minute'), {
        status: 429,
      }),
      'Fallback',
    );
    expect(quotaErr.status).toBe(429);
    expect(quotaErr.retryable).toBe(true);
    expect(quotaErr.retryAfterSec).toBe(15);
    expect(quotaErr.errorType).toBe('GEMINI_QUOTA_EXCEEDED');

    const authErr = classifyGeminiError(
      Object.assign(new Error('PERMISSION_DENIED: API_KEY_INVALID'), { status: 403 }),
      'Fallback',
    );
    expect(authErr.status).toBe(502);
    expect(authErr.retryable).toBe(false);
    expect(authErr.errorType).toBe('GEMINI_AUTH_ERROR');

    const notFoundErr = classifyGeminiError(
      Object.assign(new Error('NOT_FOUND: model not found'), { status: 404 }),
      'Fallback',
    );
    expect(notFoundErr.status).toBe(502);
    expect(notFoundErr.retryable).toBe(false);
    expect(notFoundErr.errorType).toBe('GEMINI_MODEL_NOT_FOUND');

    const unavailableErr = classifyGeminiError(
      Object.assign(new Error('503 UNAVAILABLE: upstream overloaded'), { status: 503 }),
      'Fallback',
    );
    expect(unavailableErr.status).toBe(503);
    expect(unavailableErr.retryable).toBe(true);
    expect(unavailableErr.errorType).toBe('GEMINI_UNAVAILABLE');

    const badReqErr = classifyGeminiError(
      Object.assign(new Error('INVALID_ARGUMENT: unsupported mime type'), { status: 400 }),
      'Fallback',
    );
    expect(badReqErr.status).toBe(400);
    expect(badReqErr.retryable).toBe(false);

    const timeoutErr = classifyGeminiError(
      new Error('Upstream Gemini request timed out after 20000 ms'),
      'Fallback',
    );
    expect(timeoutErr.status).toBe(504);
    expect(timeoutErr.retryable).toBe(false);
    expect(timeoutErr.errorType).toBe('UPSTREAM_TIMEOUT');
  });

  it('retries transient 503/429 errors once with bounded backoff and does not retry auth errors', async () => {
    const transientOp = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('503 UNAVAILABLE'), { status: 503 }))
      .mockResolvedValueOnce({ ok: true });

    const res = await callGeminiWithReliability(transientOp, {
      maxRetries: 1,
      baseDelayMs: 2,
      timeoutMs: 1000,
    });
    expect(res).toEqual({ ok: true });
    expect(transientOp).toHaveBeenCalledTimes(2);

    const authOp = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('API_KEY_INVALID'), { status: 403 }));
    await expect(
      callGeminiWithReliability(authOp, { maxRetries: 2, baseDelayMs: 2, timeoutMs: 1000 }),
    ).rejects.toThrow(/API_KEY_INVALID/);
    expect(authOp).toHaveBeenCalledTimes(1);
  });

  it('formats text/plain attachments as bounded untrusted text parts and binary modalities as inlineData', () => {
    const txtPart = buildAttachmentPart({
      fileName: 'notes.txt',
      mimeType: 'text/plain',
      base64Data: Buffer.from('Patient visited clinic on 2026-12-01').toString('base64'),
    });
    expect('text' in txtPart).toBe(true);
    if ('text' in txtPart) {
      expect(txtPart.text).toContain('notes.txt');
      expect(txtPart.text).toContain('Patient visited clinic on 2026-12-01');
    }

    const pdfPart = buildAttachmentPart({
      fileName: 'report.pdf',
      mimeType: 'application/pdf',
      base64Data: Buffer.from('%PDF-1.4 sample').toString('base64'),
    });
    expect('inlineData' in pdfPart).toBe(true);

    const audioPart = buildAttachmentPart({
      fileName: 'voice.mp3',
      mimeType: 'audio/mpeg',
      base64Data: Buffer.from('ID3audio').toString('base64'),
    });
    expect('inlineData' in audioPart).toBe(true);
  });
});
