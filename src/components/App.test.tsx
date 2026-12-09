// @vitest-environment jsdom
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../lib/firebase', () => ({
  auth: null,
  db: null,
  googleAuthProvider: {},
  testFirestoreConnection: vi.fn().mockResolvedValue(false),
}));

describe('App SPA navigation, RTL accessibility, and keyboard interaction', () => {
  let container: HTMLDivElement;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.dir = 'ltr';
    document.documentElement.lang = 'en';
    container = document.createElement('div');
    document.body.appendChild(container);

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/health')) {
        return new Response(
          JSON.stringify({
            status: 'ok',
            geminiConfigured: false,
            demoMode: true,
            supabaseConfigured: false,
            databaseRequired: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/telemetry')) {
        return new Response(
          JSON.stringify({
            totalRequests: 1,
            successfulRequests: 1,
            failedRequests: 0,
            successRatePct: 100,
            errorRatePct: 0,
            avgLatencyMs: 5,
            p90LatencyMs: 5,
            p95LatencyMs: 5,
            totalTokens: 0,
            estimatedCostUsd: 0,
            recentEntries: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    container.remove();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('renders skip link, landmark navigation with aria-current, toggles Urdu RTL cleanly, and closes notifications with Escape', async () => {
    const root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(App));
    });

    // Skip link + main landmark check
    const skipLink = container.querySelector('a[href="#main-content"]');
    const mainEl = container.querySelector('main#main-content');
    expect(skipLink).not.toBeNull();
    expect(mainEl).not.toBeNull();

    // Active nav button uses aria-current="page"
    const activeBtn = container.querySelector('button[aria-current="page"]');
    expect(activeBtn?.textContent).toContain('Overview');

    // Language switch to Urdu sets document dir="rtl", then back to English sets dir="ltr"
    const langSelect = container.querySelector('select[aria-label="Global language selector"]') as HTMLSelectElement;
    expect(langSelect).not.toBeNull();

    await act(async () => {
      langSelect.value = 'ur';
      langSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ur');

    await act(async () => {
      langSelect.value = 'en';
      langSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(document.documentElement.dir).toBe('ltr');

    // Notifications dropdown opens and Escape closes it
    const notifBtn = container.querySelector('button[aria-label="Notifications"]') as HTMLButtonElement;
    expect(notifBtn.getAttribute('aria-expanded')).toBe('false');
    await act(async () => {
      notifBtn.click();
    });
    expect(notifBtn.getAttribute('aria-expanded')).toBe('true');

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(notifBtn.getAttribute('aria-expanded')).toBe('false');

    await act(async () => {
      root.unmount();
    });
  });
});
