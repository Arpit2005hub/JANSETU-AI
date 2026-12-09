import { getLanguageMeta, SUPPORTED_LANGUAGES } from '../i18n/translations.ts';
import {
  AssistantStructuredResult,
  LanguageCode,
  UploadedAttachment,
} from '../types/assistant.ts';
import { DOMAIN_META, DomainId, ModalityId } from '../types/evaluation.ts';

function detectInputLanguageHeuristic(text: string): string {
  if (/[\u0900-\u097F]/.test(text)) return 'hi (Devanagari)';
  if (/[\u0980-\u09FF]/.test(text)) return 'bn/as';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml';
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa';
  if (/[\u0600-\u06FF]/.test(text)) return 'ur';
  if (/[\u0B00-\u0B7F]/.test(text)) return 'or';
  const lower = text.toLowerCase();
  if (/\b(hai|kya|nahi|karein|chahiye|baat|dard|khet|paani|samasya|mein|par)\b/.test(lower)) {
    return 'hinglish';
  }
  return 'en';
}

function routeDomainHeuristic(text: string, requested: 'auto' | DomainId): DomainId {
  if (requested !== 'auto') return requested;
  const lower = text.toLowerCase();
  if (/(chest pain|pasina|hospital|tablet|prescription|hba1c|creatinine|fever|doctor|symptom|heart|dawai)/.test(lower)) {
    return 'healthcare';
  }
  if (/(flood|fire|sparking|trapped|earthquake|rescue|sos|emergency|112|ambulance|injured)/.test(lower)) {
    return 'emergency';
  }
  if (/(crop|paddy|wheat|leaf|blight|kisan|dhaan|khet|fasal|gehu|pest|fertilizer|irrigation|farmer|soil)/.test(lower)) {
    return 'agriculture';
  }
  if (/(traffic|jam|flyover|waterlogging|highway|road|accident|detour|signal|pothole)/.test(lower)) {
    return 'traffic';
  }
  if (/(syllabus|exam|scholarship|study|physics|chemistry|student|college|university|homework)/.test(lower)) {
    return 'education';
  }
  if (/(whatsapp|forward|scam|otp|fake news|circular|rumor|misinformation|phishing)/.test(lower)) {
    return 'news';
  }
  return 'civic';
}

function extractSimpleEntities(text: string, files?: UploadedAttachment[]): string[] {
  const tokens = text
    .split(/[\s,.;:!?()]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4)
    .slice(0, 6);
  const fileNames = (files ?? []).map((f) => `file:${f.fileName}`);
  return Array.from(new Set([...tokens, ...fileNames])).slice(0, 8);
}

const DEMO_DOMAIN_TEMPLATES: Record<
  DomainId,
  {
    intent: string;
    guidance: string;
    actions: string[];
    nextSteps: string[];
    safetyKeywords?: RegExp;
  }
> = {
  healthcare: {
    intent: 'healthcare_document_and_symptom_triage',
    guidance:
      'DEMO SAMPLE GUIDANCE: Informational summary only — never a medical diagnosis. Call 108 / 112 immediately if acute chest pain, breathlessness, or neurological distress is present.',
    actions: [
      '[Demo Sample] Organize chronological symptoms, medications, and report dates for physician review.',
      '[Demo Sample] Seek urgent emergency care (108 / 112) if acute cardiac or red-flag symptoms are present.',
    ],
    nextSteps: [
      'Share complete lab values and medication dosages with a licensed doctor.',
      'Connect GEMINI_API_KEY on the backend to enable live multimodal report parsing.',
    ],
    safetyKeywords: /(chest pain|tight pain|left arm|pasina|breathing|unconscious|bleeding|stroke)/i,
  },
  agriculture: {
    intent: 'agriculture_crop_and_weather_advisory',
    guidance:
      'DEMO SAMPLE GUIDANCE: Preliminary demonstration checklist. Always verify suspected crop diseases and pesticide dosages with your local Krishi Vigyan Kendra (KVK) agronomist.',
    actions: [
      '[Demo Sample] Inspect leaf undersides and drainage conditions in the affected field plot.',
      '[Demo Sample] Consult nearest KVK agricultural officer before applying chemical sprays.',
    ],
    nextSteps: [
      'Capture well-lit close-up leaf photos along with soil moisture details.',
      'Enable GEMINI_API_KEY later for live image + weather crop analysis.',
    ],
  },
  education: {
    intent: 'education_syllabus_and_study_support',
    guidance:
      'DEMO SAMPLE GUIDANCE: Demonstration academic structuring. Verify scholarship deadlines and official exam dates directly with the issuing board or portal.',
    actions: [
      '[Demo Sample] Break syllabus chapters into weekly revision blocks and practice problem sets.',
      '[Demo Sample] Gather identity, marksheet, and income certificates ahead of portal deadlines.',
    ],
    nextSteps: [
      'Confirm target exam dates and daily study hours.',
      'Enable GEMINI_API_KEY later for personalized syllabus extraction.',
    ],
  },
  emergency: {
    intent: 'emergency_incident_triage_and_helpline_routing',
    guidance:
      'DEMO SAMPLE GUIDANCE: India Emergency Helplines — 112 (National), 108 (Ambulance), 100 (Police), 101 (Fire), 1078 (NDRF/NDMA). Ensure exact GPS/landmark details are provided.',
    actions: [
      '[Demo Sample] Move to a safe location away from electrical hazards or floodwater.',
      '[Demo Sample] Contact 112 / 108 immediately after verifying location landmark and caller callback number.',
    ],
    nextSteps: [
      'Provide exact ward, street name, or GPS coordinates.',
      'User approval is required before any simulated dispatch action.',
    ],
    safetyKeywords: /(emergency|fire|sparking|flood|trapped|injured|accident|help|danger)/i,
  },
  traffic: {
    intent: 'traffic_corridor_hazard_and_detour_summary',
    guidance:
      'DEMO SAMPLE GUIDANCE: Extracted demonstration route notice. Follow local traffic police advisories on site.',
    actions: [
      '[Demo Sample] Avoid flooded or congested corridor sections and plan an alternate route.',
      '[Demo Sample] Format landmark + hazard notes for civic traffic grievance submission.',
    ],
    nextSteps: [
      'Confirm intersection name and direction of travel.',
      'Approve citizen report draft before external submission.',
    ],
  },
  civic: {
    intent: 'civic_scheme_and_grievance_preparation',
    guidance:
      'DEMO SAMPLE GUIDANCE: Sample civic document & grievance structure. No external portal URLs are invented in Demo Mode.',
    actions: [
      '[Demo Sample] Prepare identity, address proof, and ward reference number.',
      '[Demo Sample] Review formatted municipal grievance draft before submission.',
    ],
    nextSteps: [
      'Verify exact municipality, ward number, and applicant category.',
      'Enable GEMINI_API_KEY later for live multilingual form assistance.',
    ],
  },
  news: {
    intent: 'public_info_and_misinformation_check',
    guidance:
      'DEMO SAMPLE GUIDANCE: Unverified forwards requesting OTPs, urgent fees, or unknown shortened links carry high phishing risk. Never share bank credentials.',
    actions: [
      '[Demo Sample] Do not click unverified links or share OTP/bank details.',
      '[Demo Sample] Cross-check publication dates and official government gazette notices.',
    ],
    nextSteps: [
      'Attach full circular date and issuing department header if available.',
      'Treat uncorroborated claims as "Not independently verified."',
    ],
  },
};

const DEMO_PREFIX_BY_LANG: Partial<Record<LanguageCode, string>> = {
  en: '[DEMO MODE — SAMPLE RESPONSE]',
  hi: '[डेमो मोड — नमूना उत्तर (लाइव जेमिनी एआई सक्रिय नहीं है)]',
  hinglish: '[DEMO MODE — SAMPLE JAWAB (AI Integration Pending)]',
  bn: '[ডেমো মোড — নমুনা উত্তর]',
  mr: '[डेमो मोड — नमुना प्रतिसाद]',
  ta: '[டெமோ பயன்முறை — மாதிரி பதில்]',
  te: '[డెమో మోడ్ — నమూనా ప్రతిస్పందన]',
  gu: '[ડેમો મોડ — નમૂના પ્રતિસાદ]',
  kn: '[ಡೆಮೊ ಮೋಡ್ — ಮಾದರಿ ಪ್ರತಿಕ್ರಿಯೆ]',
  ml: '[ഡെമോ മോഡ് — മാതൃകാ പ്രതികരണം]',
  pa: '[ਡੈਮੋ ਮੋਡ — ਨਮੂਨਾ ਜਵਾਬ]',
  ur: '[ڈیمو موڈ — نمونہ جواب (لائیو جیمنی اے آئی فعال نہیں ہے)]',
  or: '[ଡେମୋ ମୋଡ୍ — ନମୁନା ଉତ୍ତର]',
  as: '[ডেম’ ম’ড — নমুনা উত্তৰ]',
  es: '[MODO DEMO — RESPUESTA DE MUESTRA]',
  fr: '[MODE DÉMO — RÉPONSE EXEMPLE]',
};

export function buildDemoAssistantResponse(params: {
  inputText: string;
  modality: ModalityId;
  domainMode: 'auto' | DomainId;
  workflowTask?: string;
  inputLanguage: 'auto' | LanguageCode;
  outputLanguage: LanguageCode;
  contextNotes?: string;
  files?: UploadedAttachment[];
}): {
  result: AssistantStructuredResult;
  model: string;
  latencyMs: number;
  tokensUsed: number;
  estimatedCostUsd: number;
  isDemo: true;
} {
  const domain = routeDomainHeuristic(params.inputText, params.domainMode);
  const template = DEMO_DOMAIN_TEMPLATES[domain];
  const detectedLang =
    params.inputLanguage === 'auto'
      ? detectInputLanguageHeuristic(params.inputText)
      : params.inputLanguage;
  const outMeta = getLanguageMeta(params.outputLanguage);
  const demoPrefix = DEMO_PREFIX_BY_LANG[params.outputLanguage] ?? DEMO_PREFIX_BY_LANG.en!;
  const entities = extractSimpleEntities(params.inputText, params.files);

  const safetyAlert = template.safetyKeywords
    ? template.safetyKeywords.test(params.inputText)
    : false;

  const missingInformation: string[] = [];
  if (!params.contextNotes) {
    missingInformation.push('Additional context (location, dates, or reference document) not provided');
  }
  if (domain === 'emergency' && !/(pin|gps|ward|road|near|landmark|sector)/i.test(params.inputText + (params.contextNotes ?? ''))) {
    missingInformation.push('Exact location landmark or GPS coordinates missing');
  }
  missingInformation.push('Live Gemini AI key is not configured (running in Demo Mode)');

  const responseText = [
    `${demoPrefix}`,
    `Domain: ${DOMAIN_META[domain].label} | Output Language: ${outMeta.name} (${outMeta.nativeName})`,
    params.workflowTask ? `Workflow: ${params.workflowTask}` : '',
    `Sample Analysis: This is a pre-structured demonstration preview generated locally because GEMINI_API_KEY is not configured ("AI Integration Pending"). Based on your ${params.modality} input ("${params.inputText.slice(0, 140)}${params.inputText.length > 140 ? '...' : ''}"), JANSETU AI routes this request to ${DOMAIN_META[domain].label}, extracts key entities, enforces safety checks, and requires your explicit approval before any action.`,
    `Enable live Gemini AI later by configuring GEMINI_API_KEY in your backend environment variables.`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const result: AssistantStructuredResult = {
    understanding: {
      detectedLanguage: detectedLang,
      intent: template.intent,
      domain,
      secondaryDomains: [],
      summary: `${demoPrefix} Sample intent classification (${template.intent}) routed to ${DOMAIN_META[domain].label} for demonstration only.`,
    },
    extractedInfo: {
      entities,
      dates: [],
      keyFacts: [
        `Input snippet captured (${params.inputText.length} chars, modality: ${params.modality})`,
        params.files && params.files.length > 0
          ? `${params.files.length} validated attachment(s) inspected locally (filename/size/MIME)`
          : 'No binary attachments provided',
        params.contextNotes ? `User context noted: ${params.contextNotes}` : 'No extra context supplied',
      ],
      missingInformation,
    },
    aiAnalysis: {
      responseText,
      translatedOutput: responseText,
      originalLanguageText: `[DEMO SAMPLE ORIGINAL (${detectedLang})]: ${params.inputText}`,
      domainGuidanceNote: template.guidance,
      safetyAlert,
    },
    evidenceAndReferences: {
      verificationStatus: 'UNVERIFIED',
      verificationNotice:
        'Not independently verified. DEMO MODE — Sample demonstration output (AI Integration Pending; not generated by live Gemini AI).',
      sources: [],
      conflictingClaims: [],
    },
    confidenceAndLimitations: {
      confidenceLevel: 'LOW',
      uncertaintyNotes: [
        'AI Integration Pending: GEMINI_API_KEY is not configured on the backend.',
        'Demo Mode displays structured sample guidance only and does not invoke live LLM reasoning.',
      ],
      limitations: [
        'No external fact-checking or live OCR/vision inference is executed in Demo Mode.',
        'Connect GEMINI_API_KEY in backend secrets/environment variables to enable real Gemini AI analysis.',
      ],
    },
    recommendedActions: {
      actions: template.actions,
      requiresUserApprovalBeforeAction: true,
    },
    nextSteps: template.nextSteps,
    isDemo: true,
  };

  return {
    result,
    model: 'demo-mode (AI Integration Pending)',
    latencyMs: 1.5,
    tokensUsed: 0,
    estimatedCostUsd: 0,
    isDemo: true,
  };
}

export function buildDemoTranslationResponse(params: {
  text: string;
  sourceLanguage: 'auto' | LanguageCode;
  targetLanguage: LanguageCode;
  fileData?: UploadedAttachment;
}) {
  const detectedLanguage =
    params.sourceLanguage === 'auto'
      ? detectInputLanguageHeuristic(params.text)
      : params.sourceLanguage;
  const targetMeta =
    SUPPORTED_LANGUAGES.find((l) => l.code === params.targetLanguage) ?? SUPPORTED_LANGUAGES[0];
  const prefix = DEMO_PREFIX_BY_LANG[params.targetLanguage] ?? DEMO_PREFIX_BY_LANG.en!;

  const original =
    params.text.trim() ||
    (params.fileData
      ? `[Attachment metadata only in Demo Mode: ${params.fileData.fileName} (${params.fileData.mimeType}, ${Math.round(params.fileData.sizeBytes / 1024)} KB)]`
      : '');

  return {
    detectedLanguage,
    extractedOriginalText: original,
    translatedText: `${prefix}\nTarget Language: ${targetMeta.name} (${targetMeta.nativeName})\n\nLive neural translation requires GEMINI_API_KEY on the backend ("AI Integration Pending"). Demo Preview preserves your original content below for UI & RTL layout testing:\n\n${original}`,
    keyTerms: extractSimpleEntities(original),
    uncertaintyNotes:
      'DEMO MODE SAMPLE — AI Integration Pending. Add GEMINI_API_KEY on the backend to enable live 16-language Gemini translation and document OCR.',
    latencyMs: 1.2,
    tokensUsed: 0,
    isDemo: true,
  };
}
