// @vitest-environment jsdom
import React, { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSpeechInput } from './useSpeechInput';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface HookSnapshot {
  isRecording: boolean;
  voiceError: string | null;
  toggleRecording: ReturnType<typeof useSpeechInput>['toggleRecording'];
  speakText: ReturnType<typeof useSpeechInput>['speakText'];
  clearVoiceError: ReturnType<typeof useSpeechInput>['clearVoiceError'];
}

function Harness({ onSnap }: { onSnap: (s: HookSnapshot) => void }) {
  const api = useSpeechInput();
  useEffect(() => {
    onSnap({
      isRecording: api.isRecording,
      voiceError: api.voiceError,
      toggleRecording: api.toggleRecording,
      speakText: api.speakText,
      clearVoiceError: api.clearVoiceError,
    });
  }, [api, onSnap]);
  return null;
}

describe('useSpeechInput', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
    delete (window as { SpeechRecognition?: unknown }).SpeechRecognition;
    delete (window as { speechSynthesis?: unknown }).speechSynthesis;
    delete (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;
    vi.restoreAllMocks();
  });

  it('sets accessible fallback error when Web Speech API is unavailable', async () => {
    let snap: HookSnapshot | undefined;
    const root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(Harness, { onSnap: (s) => (snap = s) }));
    });

    let started = false;
    await act(async () => {
      started = snap!.toggleRecording('hi', () => {});
    });

    expect(started).toBe(false);
    expect(snap!.isRecording).toBe(false);
    expect(snap!.voiceError).toContain('Web Speech API is unavailable');

    await act(async () => {
      root.unmount();
    });
  });

  it('captures speech transcript and cleans up recognition + speechSynthesis on unmount', async () => {
    const stopSpy = vi.fn();
    const startSpy = vi.fn();
    interface MockRecognitionShape {
      lang: string;
      onresult: ((e: { results: Array<Array<{ transcript: string }>> }) => void) | null;
      stop: () => void;
      start: () => void;
    }
    const holder: { instance: MockRecognitionShape | null } = { instance: null };

    class MockSpeechRecognition {
      lang = '';
      interimResults = false;
      maxAlternatives = 1;
      onresult = null;
      onerror = null;
      onend = null;
      start = startSpy;
      stop = stopSpy;
      constructor() {
        holder.instance = this as unknown as MockRecognitionShape;
      }
    }

    const cancelSpy = vi.fn();
    const speakSpy = vi.fn();
    (window as { SpeechRecognition?: unknown }).SpeechRecognition = MockSpeechRecognition;
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { cancel: cancelSpy, speak: speakSpy },
    });
    (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance = class {
      lang = '';
      constructor(public text: string) {}
    };

    let snap: HookSnapshot | undefined;
    const root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(Harness, { onSnap: (s) => (snap = s) }));
    });

    const received: string[] = [];
    await act(async () => {
      const ok = snap!.toggleRecording('hi', (txt) => received.push(txt));
      expect(ok).toBe(true);
    });

    expect(startSpy).toHaveBeenCalledTimes(1);
    expect(holder.instance?.lang).toBe('hi-IN');
    expect(snap!.isRecording).toBe(true);

    // Emit speech result
    await act(async () => {
      holder.instance?.onresult?.({
        results: [[{ transcript: 'Mujhe PM-KISAN status dekhna hai' }]],
      });
    });

    expect(received).toEqual(['Mujhe PM-KISAN status dekhna hai']);
    expect(snap!.isRecording).toBe(false);

    // Trigger TTS and start recording again, then unmount to verify cleanup
    await act(async () => {
      snap!.speakText('Namaste', 'hi');
      snap!.toggleRecording('hi', () => {});
    });
    expect(speakSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      root.unmount();
    });
    expect(stopSpy).toHaveBeenCalledTimes(1);
    expect(cancelSpy).toHaveBeenCalled();
  });
});
