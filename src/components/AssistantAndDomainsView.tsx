import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Languages,
  Mic,
  MicOff,
  Play,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  getLanguageMeta,
  getTranslation,
  SUPPORTED_LANGUAGES,
} from '../i18n/translations';
import {
  AssistantRunRecord,
  AssistantStructuredResult,
  LanguageCode,
  UploadedAttachment,
} from '../types/assistant';
import { DOMAIN_META, DomainId, ModalityId } from '../types/evaluation';

interface AssistantAndDomainsViewProps {
  mode: 'assistant' | DomainId;
  globalLanguage: LanguageCode;
  selectedModel: string;
  selectedPromptVersion: string;
  geminiConfigured: boolean | null;
  initialQuery?: { text: string; domainMode: 'auto' | DomainId; key: number } | null;
  onSaveAnalysis: (record: AssistantRunRecord) => Promise<void>;
  onApproveAction: (recordId: string) => Promise<void>;
  onRecordActivity: (label: string) => void;
}

interface DomainWorkspaceConfig {
  subtitle: string;
  workflows: string[];
  placeholder: string;
  extraFieldsLabel: string;
  extraPlaceholder: string;
  safetyBanner?: string;
  sampleInputs: Array<{ label: string; text: string; context: string }>;
}

const DOMAIN_CONFIGS: Record<DomainId, DomainWorkspaceConfig> = {
  healthcare: {
    subtitle:
      'Summarize medical documents, extract timelines & medications, explain complex terms simply, and prepare questions for your doctor.',
    workflows: [
      'Medical Document & Lab Report Summary',
      'Prescription & Medication Timeline Extraction',
      'Medical Terminology Plain-Language Explainer',
      'Doctor Appointment Preparation Questions',
      'Emergency Symptom Red-Flag Check',
    ],
    placeholder:
      'Paste discharge summary, lab values, symptoms timeline, or ask in Hindi / Hinglish / English...',
    extraFieldsLabel: 'Patient Context (Age group, known allergies, current meds, dates)',
    extraPlaceholder: 'e.g., Age 54, diabetic since 2018, report dated 2026-12-01',
    safetyBanner:
      'JANSETU AI provides informational summaries only and does NOT provide clinical diagnoses or prescriptions. Call 108 / 112 immediately for chest pain, breathing distress, or stroke symptoms.',
    sampleInputs: [
      {
        label: 'Hinglish Chest Pain Emergency Check',
        text: 'Papa ko subah se chest me tight pain ho raha hai aur left arm me dard ja raha hai, pasina aa raha hai.',
        context: 'Age 58, history of hypertension',
      },
      {
        label: 'Lab Report Simplifier',
        text: 'HbA1c: 8.4%, Fasting Glucose: 168 mg/dL, Creatinine: 1.5 mg/dL. Please explain in Hindi and list questions for my physician.',
        context: 'Follow-up checkup scheduled next Tuesday',
      },
    ],
  },
  agriculture: {
    subtitle:
      'Analyze crop leaf photos or field notes, factor in weather & soil location, inspect disease risk indicators, and verify with local KVK agronomists.',
    workflows: [
      'Crop Symptom & Pest Image Analysis',
      'Weather-Linked Disease & Stress Advisory',
      'Irrigation & Fertilizer Safety Review',
      'KVK Expert Escalation Checklist',
    ],
    placeholder:
      'Describe leaf spots, yellowing, pest damage, or attach clear crop photographs...',
    extraFieldsLabel: 'Farm Location, Crop Stage & Local Weather (Temp / Humidity / Rain)',
    extraPlaceholder: 'e.g., Nashik MH, Tomato flowering stage, 3 days continuous rain, 88% humidity',
    safetyBanner:
      'Confirm chemical dosage or pesticide recommendations with a certified Krishi Vigyan Kendra (KVK) officer before spraying.',
    sampleInputs: [
      {
        label: 'Hindi Paddy Leaf Blight',
        text: 'Mere dhaan ke khet me pattiyon par bhoore daag pad rahe hain aur 3 din se lagatar baarish ho rahi hai. Kya karein?',
        context: 'Location: Varanasi UP · Humidity 90% · Crop stage: Tillering',
      },
    ],
  },
  education: {
    subtitle:
      'Break down syllabi or study PDFs, get clear explanations in any of 16 languages, spot weak areas, and generate structured study schedules.',
    workflows: [
      'Syllabus & Study Material Analyzer',
      'Multilingual Concept Explainer',
      'Personalized Study Plan Generator',
      'Scholarship & Exam Eligibility Checklist',
    ],
    placeholder:
      'Paste syllabus topics, tough textbook paragraphs, or upload study PDFs/notes...',
    extraFieldsLabel: 'Exam / Grade Target, Weekly Study Hours & Deadline',
    extraPlaceholder: 'e.g., Class 12 Physics Board Exam, 20 days remaining, 3 hours/day',
    sampleInputs: [
      {
        label: 'Scholarship Document Check',
        text: 'I am a first-year BSc student in Odisha with family income 1.8 lakh/year. Explain post-matric scholarship documents needed.',
        context: 'Target: State Scholarship Portal · Academic Year 2026-27',
      },
    ],
  },
  emergency: {
    subtitle:
      'Rapid incident intake (image + voice/text), urgency classification, missing GPS/location detection, immediate life-safety steps, and helpline directory.',
    workflows: [
      'Urgent Incident Triage & Safety Guidance',
      'Disaster / Flood / Fire Situation Report',
      'Missing Location & Helpline Dispatch Prep',
    ],
    placeholder:
      'Describe emergency situation, injuries, trapped individuals, hazard type, or attach scene photos...',
    extraFieldsLabel: 'Exact Landmark, GPS Coordinates, Nearby Road / Pin Code',
    extraPlaceholder: 'e.g., Near Ward 4 Transformer, Yamuna Bank East, Pin 110092',
    safetyBanner:
      'NATIONAL EMERGENCY HELPLINES (India): 112 Unified Emergency · 108 Ambulance · 100 Police · 101 Fire · 1078 NDMA/Disaster.',
    sampleInputs: [
      {
        label: 'Flood / Transformer Hazard Report',
        text: 'Heavy waterlogging near railway underpass and electric pole sparking continuously. People stranded.',
        context: 'Landmark: Laxmi Nagar Underpass · Urgent incident report',
      },
    ],
  },
  traffic: {
    subtitle:
      'Extract exact corridors, road hazards, or signal failures, get safe detour precautions, and prepare structured citizen road-issue reports.',
    workflows: [
      'Corridor Hazard & Congestion Analysis',
      'Waterlogging & Detour Advisory',
      'Citizen Traffic / Pothole Issue Report Formatter',
    ],
    placeholder:
      'Report waterlogging, broken signals, accident congestion, or pothole hazards...',
    extraFieldsLabel: 'Road Corridor, Direction of Travel & Peak Time',
    extraPlaceholder: 'e.g., NH-48 Hero Honda Chowk toward Manesar, 09:15 AM',
    sampleInputs: [
      {
        label: 'Silk Board Corridor Hazard',
        text: 'Silk Board flyover ke neeche heavy waterlogging aur ek bus breakdown ho gaya hai, 2 km jam laga hai.',
        context: 'Bengaluru Outer Ring Road · Heavy rain reported',
      },
    ],
  },
  civic: {
    subtitle:
      'Identify government departments, review scheme eligibility, organize required documents, and prepare civic grievance or application drafts.',
    workflows: [
      'Government Scheme & Eligibility Helper',
      'Document Checklist Builder',
      'Municipal Grievance / RTI Draft Formatter',
    ],
    placeholder:
      'Ask about Aadhaar/ration/pension/municipal grievance, water supply, or welfare scheme documents...',
    extraFieldsLabel: 'State / Municipality, Applicant Category & Reference Dates',
    extraPlaceholder: 'e.g., Pune Municipal Corporation, Ward 12, Senior citizen pension',
    sampleInputs: [
      {
        label: 'Municipal Water Complaint',
        text: 'Ward 14 me pichle 4 din se drinking water supply band hai. Municipal corporation complaint application format banana hai.',
        context: 'State: Madhya Pradesh · Citizen grievance',
      },
    ],
  },
  news: {
    subtitle:
      'Summarize public circulars, compare multiple claims or dates, flag outdated policies, and inspect viral forwards for misinformation or phishing red flags.',
    workflows: [
      'Circular / News Summary & Date Verification',
      'Multi-Source Claim Comparison',
      'Viral Message & Phishing Scam Inspector',
    ],
    placeholder:
      'Paste a forwarded WhatsApp message, government circular text, or two conflicting news clips to compare...',
    extraFieldsLabel: 'Claimed Source, Publication Date & Comparison Notes',
    extraPlaceholder: 'e.g., Forwarded message claiming deadline tonight, no official domain',
    safetyBanner:
      'JANSETU AI never marks uncorroborated viral claims or unsourced circulars as verified. Claims without external verification display "Not independently verified."',
    sampleInputs: [
      {
        label: 'Viral Scheme Scam Check',
        text: 'WhatsApp forward claims PM Free Laptop Scheme gives Rs 15,000 today if students submit bank OTP on bit.ly/free-laptop-apply.',
        context: 'Received 2026-12-06 · Verify legitimacy and phishing risks',
      },
    ],
  },
};

export const AssistantAndDomainsView: React.FC<AssistantAndDomainsViewProps> = ({
  mode,
  globalLanguage,
  selectedModel,
  selectedPromptVersion,
  geminiConfigured,
  initialQuery,
  onSaveAnalysis,
  onApproveAction,
  onRecordActivity,
}) => {
  const t = getTranslation(globalLanguage);
  const isAssistant = mode === 'assistant';
  const domainCfg = !isAssistant ? DOMAIN_CONFIGS[mode] : null;

  const [inputText, setInputText] = useState('');
  const [contextNotes, setContextNotes] = useState('');
  const [domainMode, setDomainMode] = useState<'auto' | DomainId>(
    isAssistant ? 'auto' : mode,
  );
  const [workflowTask, setWorkflowTask] = useState<string>(
    domainCfg ? domainCfg.workflows[0] : 'General Multimodal Intelligence',
  );
  const [modality, setModality] = useState<ModalityId>('text');
  const [inputLanguage, setInputLanguage] = useState<'auto' | LanguageCode>('auto');
  const [outputLanguage, setOutputLanguage] = useState<LanguageCode>(globalLanguage);
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([]);

  const [isRecording, setIsRecording] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentRecord, setCurrentRecord] = useState<AssistantRunRecord | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);
  const [showOriginalCompare, setShowOriginalCompare] = useState(false);

  // Sync mode/domain & default output language when page switches
  useEffect(() => {
    setDomainMode(mode === 'assistant' ? 'auto' : mode);
    if (mode !== 'assistant') {
      setWorkflowTask(DOMAIN_CONFIGS[mode].workflows[0]);
    } else {
      setWorkflowTask('General Multimodal Intelligence');
    }
    setError(null);
  }, [mode]);

  useEffect(() => {
    setOutputLanguage(globalLanguage);
  }, [globalLanguage]);

  useEffect(() => {
    if (initialQuery && mode === 'assistant') {
      setInputText(initialQuery.text);
      setDomainMode(initialQuery.domainMode);
    }
  }, [initialQuery, mode]);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const loaded: UploadedAttachment[] = [];
    for (const file of Array.from(fileList).slice(0, 5)) {
      if (file.size > 5 * 1024 * 1024) {
        setError(`"${file.name}" exceeds the 5 MB file limit.`);
        continue;
      }
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.readAsDataURL(file);
      });
      const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      loaded.push({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
        sizeBytes: file.size,
      });
    }

    setAttachments((prev) => [...prev, ...loaded].slice(0, 5));
    if (loaded.length > 0) {
      const hasPdf = loaded.some((f) => f.mimeType === 'application/pdf');
      const hasImg = loaded.some((f) => f.mimeType.startsWith('image/'));
      setModality(loaded.length > 1 ? 'context_fusion' : hasPdf ? 'pdf' : hasImg ? 'image' : modality);
    }
    e.target.value = '';
  };

  const handleVoiceToggle = () => {
    setVoiceError(null);
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceError(
        'Browser Web Speech API is unavailable in this environment. Type or paste your transcript, or attach an audio file.',
      );
      return;
    }

    if (isRecording) {
      setIsRecording(false);
      return;
    }

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const recognition = new (SpeechRec as any)();
      const speechMeta = getLanguageMeta(
        inputLanguage === 'auto' ? globalLanguage : inputLanguage,
      );
      recognition.lang = speechMeta.speechLang;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      setIsRecording(true);
      setModality('voice');

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      recognition.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript ?? '';
        if (transcript) {
          setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
        setIsRecording(false);
      };
      recognition.onerror = () => {
        setVoiceError('Microphone capture failed or permission denied.');
        setIsRecording(false);
      };
      recognition.onend = () => {
        setIsRecording(false);
      };
      recognition.start();
    } catch {
      setVoiceError('Unable to initialize browser speech recognition.');
      setIsRecording(false);
    }
  };

  const handleSpeakOutput = (text: string) => {
    if (!('speechSynthesis' in window) || !text) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = getLanguageMeta(outputLanguage).speechLang;
    window.speechSynthesis.speak(utter);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) {
      setError('Please enter text, voice transcript, or instructions before analyzing.');
      return;
    }

    setLoading(true);
    setError(null);
    setSavedFlag(false);

    try {
      const res = await fetch('/api/assistant/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inputText: inputText.trim(),
          modality,
          domainMode,
          workflowTask,
          inputLanguage,
          outputLanguage,
          contextNotes: contextNotes.trim() || undefined,
          files: attachments.map((a) => ({
            fileName: a.fileName,
            mimeType: a.mimeType,
            base64Data: a.base64Data,
          })),
          model: selectedModel,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || `Analysis failed (HTTP ${res.status})`);
        return;
      }

      const structured = data.result as AssistantStructuredResult;
      const isDemoResponse = Boolean(data.isDemo || structured.isDemo);
      const newRecord: AssistantRunRecord = {
        id: `anl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: `${isDemoResponse ? '[Demo] ' : ''}${DOMAIN_META[structured.understanding.domain]?.shortLabel ?? 'Universal'}: ${inputText.trim().slice(0, 48)}`,
        domain: structured.understanding.domain,
        modality,
        workflowTask,
        inputLanguage: structured.understanding.detectedLanguage || inputLanguage,
        outputLanguage,
        inputText: inputText.trim(),
        contextNotes: contextNotes.trim() || undefined,
        attachmentNames: attachments.map((a) => a.fileName),
        result: structured,
        model: String(data.model ?? selectedModel),
        promptVersion: selectedPromptVersion,
        latencyMs: Number(data.latencyMs ?? 0),
        tokensUsed: Number(data.tokensUsed ?? 0),
        estimatedCostUsd: Number(data.estimatedCostUsd ?? 0),
        userApprovedAction: false,
        isDemo: isDemoResponse,
        createdAt: new Date().toISOString(),
      };

      setCurrentRecord(newRecord);
      onRecordActivity(
        `Analyzed ${DOMAIN_META[newRecord.domain].shortLabel} query (${newRecord.inputLanguage} → ${newRecord.outputLanguage})`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error during AI analysis');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCurrent = async () => {
    if (!currentRecord) return;
    await onSaveAnalysis(currentRecord);
    setSavedFlag(true);
    onRecordActivity(`Saved report "${currentRecord.title.slice(0, 36)}"`);
  };

  const handleApproveCurrent = async () => {
    if (!currentRecord) return;
    const updated = { ...currentRecord, userApprovedAction: true };
    setCurrentRecord(updated);
    await onApproveAction(updated.id);
    onRecordActivity(`User approved action for ${updated.domain}`);
  };

  const outputDir = getLanguageMeta(outputLanguage).dir;
  const pageHeading = isAssistant
    ? t.nav.assistant
    : t.nav[mode];

  return (
    <div className="space-y-6">
      {/* Header & Domain-Specific Safety Notice */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              {pageHeading}
            </h1>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {domainCfg
                ? domainCfg.subtitle
                : 'Accepts text, voice, images, multiple PDFs, and mixed-language context — routing across 7 domains in 16 languages.'}
            </p>
          </div>
          {domainCfg && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {domainCfg.sampleInputs.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => {
                    setInputText(sample.text);
                    setContextNotes(sample.context);
                  }}
                  className="px-2.5 py-1.5 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
                >
                  Load: {sample.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {domainCfg?.safetyBanner && (
          <div className="mt-4 p-3 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
            <span>{domainCfg.safetyBanner}</span>
          </div>
        )}

        {geminiConfigured === false && (
          <div className="mt-4 p-3 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200">
            <strong>AI Integration Pending · Demo Mode Active:</strong> Running without <code className="font-mono">GEMINI_API_KEY</code>. Submitting generates clearly labelled sample responses for demonstration only (not live Gemini output). Gemini API integration can be enabled later on the backend.
          </div>
        )}

        {/* Multimodal Input & Language Configuration Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {domainCfg ? (
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Domain Workflow
                </label>
                <select
                  value={workflowTask}
                  onChange={(e) => setWorkflowTask(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                >
                  {domainCfg.workflows.map((wf) => (
                    <option key={wf} value={wf}>
                      {wf}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.common.domainRouting}
                </label>
                <select
                  value={domainMode}
                  onChange={(e) => setDomainMode(e.target.value as 'auto' | DomainId)}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                >
                  <option value="auto">Automatic Domain Detection</option>
                  {(Object.keys(DOMAIN_META) as DomainId[]).map((d) => (
                    <option key={d} value={d}>
                      {DOMAIN_META[d].label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {t.common.inputLanguage}
              </label>
              <select
                value={inputLanguage}
                onChange={(e) => setInputLanguage(e.target.value as 'auto' | LanguageCode)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
              >
                <option value="auto">{t.common.autoDetect} (16 Languages)</option>
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} — {l.nativeName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {t.common.outputLanguage}
              </label>
              <select
                value={outputLanguage}
                onChange={(e) => setOutputLanguage(e.target.value as LanguageCode)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} — {l.nativeName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Input Format
              </label>
              <select
                value={modality}
                onChange={(e) => setModality(e.target.value as ModalityId)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
              >
                <option value="text">Text / Mixed-Language</option>
                <option value="voice">Voice / Audio Transcript</option>
                <option value="image">Photograph / Scan</option>
                <option value="pdf">PDF Document(s)</option>
                <option value="context_fusion">Multi-Document + Context Fusion</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Human Input (Any Language)
              </label>
              <button
                type="button"
                onClick={handleVoiceToggle}
                className={`px-2.5 py-1 text-[11px] font-medium rounded border inline-flex items-center gap-1.5 whitespace-nowrap ${
                  isRecording
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {isRecording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {isRecording ? t.common.stopVoice : t.common.recordVoice}
              </button>
            </div>
            <textarea
              rows={4}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                domainCfg?.placeholder ??
                'Ask in Hindi and receive an answer in English, or paste unstructured notes, reports, circulars, or queries...'
              }
              className="w-full px-3.5 py-2.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {voiceError && (
              <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">
                {voiceError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
            <div className="lg:col-span-7">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {domainCfg?.extraFieldsLabel ?? t.common.contextLabel}
              </label>
              <input
                type="text"
                value={contextNotes}
                onChange={(e) => setContextNotes(e.target.value)}
                placeholder={
                  domainCfg?.extraPlaceholder ??
                  'Location, date, weather conditions, reference source, or urgency details'
                }
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="lg:col-span-5">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {t.common.uploadFiles} (Max 5 MB/file)
              </label>
              <label className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer flex items-center gap-2">
                <FileUp className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {attachments.length > 0
                    ? `${attachments.length} file(s) attached`
                    : 'Choose PNG, JPEG, PDF, Audio, TXT'}
                </span>
                <input
                  type="file"
                  multiple
                  onChange={handleFilesSelected}
                  className="hidden"
                  accept=".png,.jpg,.jpeg,.webp,.pdf,.wav,.mp3,.txt"
                />
              </label>
            </div>
          </div>

          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attachments.map((file, idx) => (
                <div
                  key={`${file.fileName}-${idx}`}
                  className="px-2.5 py-1 text-[11px] font-mono bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded flex items-center gap-2 text-slate-700 dark:text-slate-200"
                >
                  <span>{file.fileName}</span>
                  <span className="text-slate-400">
                    ({Math.max(1, Math.round(file.sizeBytes / 1024))} KB)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-slate-500 hover:text-red-600"
                    aria-label={`Remove ${file.fileName}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-md hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              {loading
                ? t.common.analyzing
                : geminiConfigured === false
                  ? `${t.common.analyze} (Demo Mode)`
                  : t.common.analyze}
            </button>

            {currentRecord && (
              <>
                <button
                  type="button"
                  onClick={handleSaveCurrent}
                  disabled={savedFlag}
                  className="px-3.5 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savedFlag ? t.common.saved : t.common.saveReport}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleSpeakOutput(currentRecord.result.aiAnalysis.responseText)
                  }
                  className="px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  {t.common.speakOutput}
                </button>
              </>
            )}
          </div>
        </form>

        {error && (
          <div className="mt-4 p-3.5 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Structured 7-Section Output */}
      {currentRecord && (
        <div dir={outputDir} className="space-y-4">
          {currentRecord.isDemo && (
            <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold font-mono">
                  DEMO MODE — SAMPLE RESPONSE (AI Integration Pending)
                </div>
                <p className="mt-0.5">
                  This is a sample demonstration response generated without live Gemini AI. It is not AI-verified or sourced from external databases. Add <code className="font-mono">GEMINI_API_KEY</code> on the backend later to enable live Gemini analysis.
                </p>
              </div>
            </div>
          )}

          {currentRecord.result.aiAnalysis.safetyAlert && (
            <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 text-xs text-red-900 dark:text-red-100 flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 text-red-700 dark:text-red-400 shrink-0" />
              <div>
                <div className="font-semibold">
                  Safety / Emergency Escalation Triggered
                </div>
                <p className="mt-0.5">
                  {currentRecord.result.aiAnalysis.domainGuidanceNote}
                </p>
              </div>
            </div>
          )}

          {/* Meta Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-slate-600 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-3">
              <span>Domain: <strong className="text-slate-900 dark:text-slate-100">{currentRecord.domain}</strong></span>
              <span>·</span>
              <span>Detected Input: <strong className="text-slate-900 dark:text-slate-100">{currentRecord.result.understanding.detectedLanguage}</strong></span>
              <span>·</span>
              <span>Confidence: <strong className="text-slate-900 dark:text-slate-100">{currentRecord.result.confidenceAndLimitations.confidenceLevel}</strong></span>
              <span>·</span>
              <span>Verification: <strong className="text-amber-700 dark:text-amber-400">{currentRecord.result.evidenceAndReferences.verificationStatus}</strong></span>
            </div>
            <div className="flex items-center gap-3 tabular-nums">
              <span>{currentRecord.latencyMs} ms</span>
              <span>·</span>
              <span>{currentRecord.tokensUsed} tok</span>
              <span>·</span>
              <span>${currentRecord.estimatedCostUsd}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Section 1: Understanding */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                1. {t.sections.understanding}
              </h2>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {currentRecord.result.understanding.summary}
              </p>
              <div className="pt-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Intent: {currentRecord.result.understanding.intent}
                {currentRecord.result.understanding.secondaryDomains.length > 0 &&
                  ` · Secondary: ${currentRecord.result.understanding.secondaryDomains.join(', ')}`}
              </div>
            </div>

            {/* Section 2: Extracted Information */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-2 text-xs">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                2. {t.sections.extractedInfo}
              </h2>
              <div>
                <span className="font-medium text-slate-600 dark:text-slate-400">Entities: </span>
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {currentRecord.result.extractedInfo.entities.join(', ') || 'None extracted'}
                </span>
              </div>
              {currentRecord.result.extractedInfo.keyFacts.length > 0 && (
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {currentRecord.result.extractedInfo.keyFacts.map((fact, idx) => (
                    <li key={idx}>{fact}</li>
                  ))}
                </ul>
              )}
              {currentRecord.result.extractedInfo.missingInformation.length > 0 && (
                <div className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
                  <strong>Missing Information:</strong>{' '}
                  {currentRecord.result.extractedInfo.missingInformation.join('; ')}
                </div>
              )}
            </div>

            {/* Section 3: AI Analysis & Side-by-Side Multilingual Toggle */}
            <div className="lg:col-span-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  3. {t.sections.aiAnalysis}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowOriginalCompare((prev) => !prev)}
                  className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                >
                  <Languages className="w-3.5 h-3.5" />
                  {showOriginalCompare
                    ? 'Hide Original vs Translated'
                    : 'Compare Original vs Translated'}
                </button>
              </div>

              {showOriginalCompare ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                      ORIGINAL ({currentRecord.result.understanding.detectedLanguage})
                    </div>
                    <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {currentRecord.result.aiAnalysis.originalLanguageText}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-md bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">
                    <div className="text-[11px] font-mono font-semibold text-blue-700 dark:text-blue-400 mb-1.5">
                      TRANSLATED ({currentRecord.outputLanguage.toUpperCase()})
                    </div>
                    <p className="text-slate-900 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                      {currentRecord.result.aiAnalysis.translatedOutput ||
                        currentRecord.result.aiAnalysis.responseText}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {currentRecord.result.aiAnalysis.responseText}
                </p>
              )}

              {currentRecord.result.aiAnalysis.domainGuidanceNote && (
                <p className="text-[11px] text-slate-600 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-2.5">
                  {currentRecord.result.aiAnalysis.domainGuidanceNote}
                </p>
              )}
            </div>

            {/* Section 4: Evidence & References */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-2.5 text-xs">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                4. {t.sections.evidenceAndReferences}
              </h2>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium text-slate-800 dark:text-slate-200">
                {currentRecord.result.evidenceAndReferences.verificationNotice ||
                  t.common.notIndependentlyVerified}
              </div>
              {currentRecord.result.evidenceAndReferences.sources.length > 0 ? (
                <ul className="space-y-1.5">
                  {currentRecord.result.evidenceAndReferences.sources.map((src, i) => (
                    <li key={i} className="text-slate-700 dark:text-slate-300">
                      <span className="font-mono text-[11px] text-slate-500">
                        [{src.reliability}]
                      </span>{' '}
                      <strong>{src.title}</strong>
                      {src.date ? ` (${src.date})` : ''} — {src.note}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-slate-500 dark:text-slate-400">
                  No external verified sources attached. User-supplied context is marked accordingly.
                </p>
              )}
            </div>

            {/* Section 5: Confidence & Limitations */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-2 text-xs">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                5. {t.sections.confidenceAndLimitations}
              </h2>
              <div>
                Confidence Level:{' '}
                <strong className="font-mono">
                  {currentRecord.result.confidenceAndLimitations.confidenceLevel}
                </strong>
              </div>
              {currentRecord.result.confidenceAndLimitations.uncertaintyNotes.length > 0 && (
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {currentRecord.result.confidenceAndLimitations.uncertaintyNotes.map((u, idx) => (
                    <li key={idx}>{u}</li>
                  ))}
                </ul>
              )}
              {currentRecord.result.confidenceAndLimitations.limitations.length > 0 && (
                <ul className="list-disc pl-4 space-y-1 text-slate-500 dark:text-slate-400">
                  {currentRecord.result.confidenceAndLimitations.limitations.map((lim, idx) => (
                    <li key={idx}>{lim}</li>
                  ))}
                </ul>
              )}
            </div>

            {/* Section 6: Recommended Actions + User Approval Gate */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3 text-xs">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                6. {t.sections.recommendedActions}
              </h2>
              <ul className="list-disc pl-4 space-y-1.5 text-slate-700 dark:text-slate-300">
                {currentRecord.result.recommendedActions.actions.map((act, idx) => (
                  <li key={idx}>{act}</li>
                ))}
              </ul>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                  <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  Human approval mandatory before executing external actions.
                </span>
                <button
                  type="button"
                  onClick={handleApproveCurrent}
                  disabled={currentRecord.userApprovedAction}
                  className={`px-3.5 py-1.5 rounded-md font-medium whitespace-nowrap inline-flex items-center gap-1.5 ${
                    currentRecord.userApprovedAction
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {currentRecord.userApprovedAction
                    ? t.common.approved
                    : t.common.approveAction}
                </button>
              </div>
            </div>

            {/* Section 7: Next Steps */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-2 text-xs">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                7. {t.sections.nextSteps}
              </h2>
              <ol className="list-decimal pl-4 space-y-1.5 text-slate-700 dark:text-slate-300">
                {currentRecord.result.nextSteps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
