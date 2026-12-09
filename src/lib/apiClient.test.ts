import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest, fetchHealth } from './apiClient';

describe('apiClient', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('parses JSON response cleanly on success', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ status: 'ok', geminiConfigured: false, demoMode: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as unknown as typeof fetch;

    const health = await fetchHealth();
    expect(health.status).toBe('ok');
    expect(health.demoMode).toBe(true);
  });

  it('throws typed ApiError with server error message and HTTP status on failure', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'Invalid input modality' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as unknown as typeof fetch;

    await expect(apiRequest('/api/assistant/analyze', { method: 'POST', body: {} })).rejects.toEqual(
      expect.objectContaining({
        name: 'ApiError',
        message: 'Invalid input modality',
        status: 400,
      }),
    );
  });

  it('wraps network errors into ApiError with status 0', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Failed to fetch')) as unknown as typeof fetch;

    try {
      await apiRequest('/api/health');
      expect.unreachable('Expected ApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(0);
      expect((err as ApiError).message).toBe('Failed to fetch');
    }
  });

  it('returns status 408 ApiError when request is aborted by timeout', async () => {
    globalThis.fetch = vi.fn().mockImplementation((_url, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const abortErr = new Error('The operation was aborted');
          abortErr.name = 'AbortError';
          reject(abortErr);
        });
      });
    }) as unknown as typeof fetch;

    await expect(apiRequest('/api/health', { timeoutMs: 15 })).rejects.toEqual(
      expect.objectContaining({
        name: 'ApiError',
        status: 408,
      }),
    );
  });
});
