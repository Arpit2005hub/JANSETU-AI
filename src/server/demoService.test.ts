import { describe, expect, it } from 'vitest';
import {
  buildDemoAssistantResponse,
  buildDemoTranslationResponse,
} from './demoService';
import { DomainId } from '../types/evaluation';

const ALL_DOMAINS: DomainId[] = [
  'healthcare',
  'agriculture',
  'education',
  'emergency',
  'traffic',
  'civic',
  'news',
];

describe('JANSETU AI Zero-Key Demo Mode Service', () => {
  it('returns clearly labelled unverified demo responses across all 7 domains', () => {
    for (const domain of ALL_DOMAINS) {
      const res = buildDemoAssistantResponse({
        inputText: 'Test demonstration request for domain workflow',
        modality: 'text',
        domainMode: domain,
        inputLanguage: 'auto',
        outputLanguage: 'en',
      });
      expect(res.isDemo).toBe(true);
      expect(res.result.isDemo).toBe(true);
      expect(res.tokensUsed).toBe(0);
      expect(res.result.understanding.domain).toBe(domain);
      expect(res.result.evidenceAndReferences.verificationStatus).toBe('UNVERIFIED');
      expect(res.result.evidenceAndReferences.verificationNotice).toContain('Not independently verified.');
      expect(res.result.evidenceAndReferences.verificationNotice).toContain('DEMO MODE');
      expect(res.result.recommendedActions.requiresUserApprovalBeforeAction).toBe(true);
    }
  });

  it('supports multilingual demo output including Urdu RTL and Hindi', () => {
    const urRes = buildDemoAssistantResponse({
      inputText: 'Emergency flood warning',
      modality: 'text',
      domainMode: 'emergency',
      inputLanguage: 'en',
      outputLanguage: 'ur',
    });
    expect(urRes.result.aiAnalysis.responseText).toContain('ڈیمو موڈ');
    expect(urRes.result.aiAnalysis.safetyAlert).toBe(true);

    const trans = buildDemoTranslationResponse({
      text: 'Kisan soochna',
      sourceLanguage: 'hinglish',
      targetLanguage: 'hi',
    });
    expect(trans.isDemo).toBe(true);
    expect(trans.translatedText).toContain('डेमो मोड');
    expect(trans.uncertaintyNotes).toContain('AI Integration Pending');
  });
});
