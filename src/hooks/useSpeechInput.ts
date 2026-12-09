import { useCallback, useEffect, useRef, useState } from 'react';
import { getLanguageMeta } from '../i18n/translations';
import { LanguageCode } from '../types/assistant';

interface SpeechRecognitionAlternativeLike {
  transcript?: string;
}

interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

interface SpeechRecognitionEventLike {
  results?: {
    [index: number]: SpeechRecognitionResultLike | undefined;
  };
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

export function useSpeechInput() {
  const [isRecording, setIsRecording] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const stopRecording = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if recognition already ended
      }
      recognitionRef.current = null;
    }
    setIsRecording(false);
  }, []);

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => {
    return () => {
      stopRecording();
      stopSpeech();
    };
  }, [stopRecording, stopSpeech]);

  const toggleRecording = useCallback(
    (
      langCode: LanguageCode,
      onTranscript: (transcript: string) => void,
    ): boolean => {
      setVoiceError(null);
      const speechWindow = window as WindowWithSpeech;
      const SpeechRec =
        speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;

      if (!SpeechRec) {
        setVoiceError(
          'Browser Web Speech API is unavailable in this environment. Type or paste your transcript, or attach an audio file.',
        );
        return false;
      }

      if (isRecording) {
        stopRecording();
        return false;
      }

      try {
        const recognition = new SpeechRec();
        recognition.lang = getLanguageMeta(langCode).speechLang;
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event) => {
          const transcript = event.results?.[0]?.[0]?.transcript ?? '';
          if (transcript) {
            onTranscript(transcript);
          }
          recognitionRef.current = null;
          setIsRecording(false);
        };
        recognition.onerror = () => {
          setVoiceError('Microphone capture failed or permission denied.');
          recognitionRef.current = null;
          setIsRecording(false);
        };
        recognition.onend = () => {
          recognitionRef.current = null;
          setIsRecording(false);
        };

        recognitionRef.current = recognition;
        setIsRecording(true);
        recognition.start();
        return true;
      } catch {
        setVoiceError('Unable to initialize browser speech recognition.');
        recognitionRef.current = null;
        setIsRecording(false);
        return false;
      }
    },
    [isRecording, stopRecording],
  );

  const speakText = useCallback((text: string, langCode: LanguageCode) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) {
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = getLanguageMeta(langCode).speechLang;
    window.speechSynthesis.speak(utterance);
  }, []);

  const clearVoiceError = useCallback(() => setVoiceError(null), []);

  return {
    isRecording,
    voiceError,
    clearVoiceError,
    toggleRecording,
    speakText,
    stopSpeech,
  };
}
