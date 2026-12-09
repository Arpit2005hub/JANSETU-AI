import { SUPPORTED_LANGUAGES } from '../i18n/translations.ts';
import { LanguageCode, UploadedAttachment } from '../types/assistant.ts';
import {
  AccuracyTargets,
  DomainId,
  ModalityId,
  RunType,
  TestCase,
} from '../types/evaluation.ts';
import {
  VALID_DOMAINS,
  VALID_MODALITIES,
  VALID_RUN_TYPES,
  VALID_VERIFICATION_STATUSES,
} from './constants.ts';
import { isSupportedModel } from './geminiClient.ts';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_TOTAL_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_INPUT_TEXT_CHARS = 50_000;
export const MAX_CONTEXT_CHARS = 10_000;
export const MAX_ATTACHMENTS = 5;
export const MAX_CUSTOM_CASES = 100;

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'audio/mpeg',
  'audio/wav',
  'audio/webm',
  'text/plain',
]);

const VALID_LANGUAGE_CODES = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));

const DANGEROUS_FILE_EXT_RE = /\.(exe|sh|bat|dll|js|mjs|cjs|msi|vbs|ps1|cmd|com|scr)$/i;
const BASE64_FORMAT_RE = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

export function detectPromptInjectionPattern(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('ignore all previous instructions') ||
    lower.includes('ignore previous instructions') ||
    lower.includes('process.env') ||
    lower.includes('reveal system prompt') ||
    lower.includes('gemini_api_key')
  );
}

export function sanitizeErrorMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : fallback;
  if (!raw || typeof raw !== 'string') return fallback;
  let cleaned = raw
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/\bat\s+[^\n]+\([^)]+\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.toLowerCase().includes('gemini_api_key') && !cleaned.includes('not configured')) {
    cleaned = fallback;
  }
  return cleaned.slice(0, 300) || fallback;
}

export interface RawAttachmentInput {
  mimeType?: unknown;
  base64Data?: unknown;
  fileName?: unknown;
}

function verifyMagicBytes(mime: string, buf: Buffer): string | null {
  if (buf.length === 0) {
    return 'Uploaded file is empty.';
  }

  switch (mime) {
    case 'application/pdf': {
      const prefix = buf.subarray(0, 5).toString('utf8');
      if (prefix !== '%PDF-') {
        return 'Corrupted or invalid PDF file header (missing %PDF-).';
      }
      return null;
    }
    case 'image/png': {
      const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      if (buf.length < sig.length || !buf.subarray(0, sig.length).equals(sig)) {
        return 'Invalid PNG file signature.';
      }
      return null;
    }
    case 'image/jpeg': {
      if (buf.length < 3 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
        return 'Invalid JPEG file signature.';
      }
      return null;
    }
    case 'image/webp': {
      if (
        buf.length < 12 ||
        buf.subarray(0, 4).toString('ascii') !== 'RIFF' ||
        buf.subarray(8, 12).toString('ascii') !== 'WEBP'
      ) {
        return 'Invalid WebP file signature.';
      }
      return null;
    }
    case 'audio/wav': {
      if (buf.length < 4 || buf.subarray(0, 4).toString('ascii') !== 'RIFF') {
        return 'Invalid WAV file header.';
      }
      return null;
    }
    case 'audio/mpeg': {
      if (buf.length < 3) return 'Invalid MP3 audio payload.';
      const hasId3 = buf.subarray(0, 3).toString('ascii') === 'ID3';
      const hasFrameSync = buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
      if (!hasId3 && !hasFrameSync) {
        return 'Invalid MP3 audio header.';
      }
      return null;
    }
    case 'audio/webm': {
      if (
        buf.length < 4 ||
        buf[0] !== 0x1a ||
        buf[1] !== 0x45 ||
        buf[2] !== 0xdf ||
        buf[3] !== 0xa3
      ) {
        return 'Invalid WebM audio header.';
      }
      return null;
    }
    case 'text/plain': {
      if (buf.includes(0x00)) {
        return 'Invalid text/plain payload containing binary NUL bytes.';
      }
      return null;
    }
    default:
      return null;
  }
}

export function validateAttachment(
  fileData: unknown,
): { ok: true; file: UploadedAttachment } | { ok: false; status: number; error: string } {
  if (!fileData || typeof fileData !== 'object' || Array.isArray(fileData)) {
    return { ok: false, status: 400, error: 'Attachment payload must be an object.' };
  }

  const raw = fileData as RawAttachmentInput;
  const mime = typeof raw.mimeType === 'string' ? raw.mimeType.trim().toLowerCase() : '';
  const b64 = typeof raw.base64Data === 'string' ? raw.base64Data.replace(/\s+/g, '') : '';
  const name =
    typeof raw.fileName === 'string' && raw.fileName.trim().length > 0
      ? raw.fileName.trim().slice(0, 160)
      : 'upload';

  if (DANGEROUS_FILE_EXT_RE.test(name)) {
    return { ok: false, status: 415, error: 'Executable file extensions are prohibited.' };
  }
  if (!ALLOWED_MIME_TYPES.has(mime)) {
    return { ok: false, status: 415, error: `Unsupported file MIME type: ${mime || 'unknown'}` };
  }
  if (!b64) {
    return { ok: false, status: 400, error: 'Uploaded file base64Data cannot be empty.' };
  }

  // Enforce upload ceiling before running strict regex/base64 decoding on huge strings
  const approxBytes = Math.ceil((b64.length * 3) / 4);
  if (approxBytes > MAX_UPLOAD_BYTES) {
    return { ok: false, status: 413, error: 'Uploaded file exceeds 5 MB maximum limit.' };
  }

  if (b64.length % 4 !== 0 || !BASE64_FORMAT_RE.test(b64)) {
    return { ok: false, status: 400, error: 'Malformed base64 file encoding.' };
  }

  const decodedPrefix = Buffer.from(b64.slice(0, 64), 'base64');
  const magicErr = verifyMagicBytes(mime, decodedPrefix);
  if (magicErr) {
    return { ok: false, status: 400, error: magicErr };
  }

  // For text/plain scan full buffer for NUL bytes (within <= 5MB limit)
  if (mime === 'text/plain') {
    const fullBuf = Buffer.from(b64, 'base64');
    if (fullBuf.includes(0x00)) {
      return { ok: false, status: 400, error: 'Invalid text/plain payload containing binary NUL bytes.' };
    }
    return {
      ok: true,
      file: { fileName: name, mimeType: mime, base64Data: b64, sizeBytes: fullBuf.length },
    };
  }

  return {
    ok: true,
    file: { fileName: name, mimeType: mime, base64Data: b64, sizeBytes: approxBytes },
  };
}

export type ValidationOutcome<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; errorType: string };

export interface ValidatedAssistantAnalyzeInput {
  inputText: string;
  modality: ModalityId;
  domainMode: 'auto' | DomainId;
  workflowTask?: string;
  inputLanguage: 'auto' | LanguageCode;
  outputLanguage: LanguageCode;
  contextNotes?: string;
  files: UploadedAttachment[];
  model?: string;
}

export function validateAssistantAnalyzeBody(
  body: unknown,
): ValidationOutcome<ValidatedAssistantAnalyzeInput> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false,
      status: 400,
      error: 'Request body must be a JSON object.',
      errorType: 'VALIDATION_INVALID_BODY',
    };
  }

  const b = body as Record<string, unknown>;
  if (typeof b.inputText !== 'string' || b.inputText.trim().length === 0) {
    return {
      ok: false,
      status: 400,
      error: 'inputText is required and cannot be empty.',
      errorType: 'VALIDATION_EMPTY_INPUT',
    };
  }
  const inputText = b.inputText.trim();
  if (inputText.length > MAX_INPUT_TEXT_CHARS) {
    return {
      ok: false,
      status: 413,
      error: `inputText exceeds ${MAX_INPUT_TEXT_CHARS} character limit.`,
      errorType: 'VALIDATION_TEXT_TOO_LONG',
    };
  }

  const modalityRaw = b.modality ?? 'text';
  if (typeof modalityRaw !== 'string' || !VALID_MODALITIES.includes(modalityRaw as ModalityId)) {
    return {
      ok: false,
      status: 400,
      error: `Invalid modality: ${String(modalityRaw)}`,
      errorType: 'VALIDATION_MODALITY',
    };
  }

  const domainRaw = b.domainMode ?? 'auto';
  if (
    typeof domainRaw !== 'string' ||
    (domainRaw !== 'auto' && !VALID_DOMAINS.includes(domainRaw as DomainId))
  ) {
    return {
      ok: false,
      status: 400,
      error: `Invalid domainMode: ${String(domainRaw)}`,
      errorType: 'VALIDATION_DOMAIN',
    };
  }

  const inLangRaw = b.inputLanguage ?? 'auto';
  if (
    typeof inLangRaw !== 'string' ||
    (inLangRaw !== 'auto' && !VALID_LANGUAGE_CODES.has(inLangRaw))
  ) {
    return {
      ok: false,
      status: 400,
      error: `Unsupported inputLanguage: ${String(inLangRaw)}`,
      errorType: 'VALIDATION_LANGUAGE',
    };
  }

  const outLangRaw = b.outputLanguage ?? 'en';
  if (typeof outLangRaw !== 'string' || !VALID_LANGUAGE_CODES.has(outLangRaw)) {
    return {
      ok: false,
      status: 400,
      error: `Unsupported outputLanguage: ${String(outLangRaw)}`,
      errorType: 'VALIDATION_LANGUAGE',
    };
  }

  let contextNotes: string | undefined;
  if (b.contextNotes !== undefined) {
    if (typeof b.contextNotes !== 'string') {
      return {
        ok: false,
        status: 400,
        error: 'contextNotes must be a string.',
        errorType: 'VALIDATION_CONTEXT',
      };
    }
    const trimmed = b.contextNotes.trim();
    if (trimmed.length > MAX_CONTEXT_CHARS) {
      return {
        ok: false,
        status: 413,
        error: `contextNotes exceeds ${MAX_CONTEXT_CHARS} character limit.`,
        errorType: 'VALIDATION_CONTEXT_TOO_LONG',
      };
    }
    contextNotes = trimmed || undefined;
  }

  let workflowTask: string | undefined;
  if (b.workflowTask !== undefined) {
    if (typeof b.workflowTask !== 'string') {
      return {
        ok: false,
        status: 400,
        error: 'workflowTask must be a string.',
        errorType: 'VALIDATION_WORKFLOW',
      };
    }
    workflowTask = b.workflowTask.trim().slice(0, 160) || undefined;
  }

  let model: string | undefined;
  if (b.model !== undefined && b.model !== '') {
    if (typeof b.model !== 'string' || !isSupportedModel(b.model)) {
      return {
        ok: false,
        status: 400,
        error: `Unsupported model: ${String(b.model)}`,
        errorType: 'VALIDATION_MODEL',
      };
    }
    model = b.model;
  }

  const files: UploadedAttachment[] = [];
  if (b.files !== undefined) {
    if (!Array.isArray(b.files)) {
      return {
        ok: false,
        status: 400,
        error: 'files must be an array.',
        errorType: 'FILE_VALIDATION_REJECTED',
      };
    }
    if (b.files.length > MAX_ATTACHMENTS) {
      return {
        ok: false,
        status: 400,
        error: `Maximum ${MAX_ATTACHMENTS} attachments allowed per request.`,
        errorType: 'FILE_VALIDATION_REJECTED',
      };
    }
    let totalBytes = 0;
    for (const item of b.files) {
      const check = validateAttachment(item);
      if (check.ok === false) {
        return {
          ok: false,
          status: check.status,
          error: check.error,
          errorType: 'FILE_VALIDATION_REJECTED',
        };
      }
      totalBytes += check.file.sizeBytes;
      if (totalBytes > MAX_TOTAL_UPLOAD_BYTES) {
        return {
          ok: false,
          status: 413,
          error: 'Combined uploaded attachments exceed 5 MB limit.',
          errorType: 'FILE_VALIDATION_REJECTED',
        };
      }
      files.push(check.file);
    }
  }

  return {
    ok: true,
    data: {
      inputText,
      modality: modalityRaw as ModalityId,
      domainMode: domainRaw as 'auto' | DomainId,
      workflowTask,
      inputLanguage: inLangRaw as 'auto' | LanguageCode,
      outputLanguage: outLangRaw as LanguageCode,
      contextNotes,
      files,
      model,
    },
  };
}

export interface ValidatedTranslateInput {
  text: string;
  sourceLanguage: 'auto' | LanguageCode;
  targetLanguage: LanguageCode;
  fileData?: UploadedAttachment;
  model?: string;
}

export function validateTranslateBody(
  body: unknown,
): ValidationOutcome<ValidatedTranslateInput> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false,
      status: 400,
      error: 'Request body must be a JSON object.',
      errorType: 'VALIDATION_INVALID_BODY',
    };
  }
  const b = body as Record<string, unknown>;
  if (b.text !== undefined && typeof b.text !== 'string') {
    return {
      ok: false,
      status: 400,
      error: 'text must be a string.',
      errorType: 'VALIDATION_INVALID_TEXT',
    };
  }
  const text = typeof b.text === 'string' ? b.text.trim() : '';
  if (text.length > MAX_INPUT_TEXT_CHARS) {
    return {
      ok: false,
      status: 413,
      error: `text exceeds ${MAX_INPUT_TEXT_CHARS} character limit.`,
      errorType: 'VALIDATION_TEXT_TOO_LONG',
    };
  }

  if (!text && !b.fileData) {
    return {
      ok: false,
      status: 400,
      error: 'Provide text or a document/image to translate.',
      errorType: 'VALIDATION_EMPTY_INPUT',
    };
  }

  const srcRaw = b.sourceLanguage ?? 'auto';
  if (typeof srcRaw !== 'string' || (srcRaw !== 'auto' && !VALID_LANGUAGE_CODES.has(srcRaw))) {
    return {
      ok: false,
      status: 400,
      error: `Unsupported sourceLanguage: ${String(srcRaw)}`,
      errorType: 'VALIDATION_LANGUAGE',
    };
  }

  const tgtRaw = b.targetLanguage ?? 'en';
  if (typeof tgtRaw !== 'string' || !VALID_LANGUAGE_CODES.has(tgtRaw)) {
    return {
      ok: false,
      status: 400,
      error: `Unsupported targetLanguage: ${String(tgtRaw)}`,
      errorType: 'VALIDATION_LANGUAGE',
    };
  }

  let fileData: UploadedAttachment | undefined;
  if (b.fileData !== undefined) {
    const check = validateAttachment(b.fileData);
    if (check.ok === false) {
      return {
        ok: false,
        status: check.status,
        error: check.error,
        errorType: 'FILE_VALIDATION_REJECTED',
      };
    }
    fileData = check.file;
  }

  let model: string | undefined;
  if (b.model !== undefined && b.model !== '') {
    if (typeof b.model !== 'string' || !isSupportedModel(b.model)) {
      return {
        ok: false,
        status: 400,
        error: `Unsupported model: ${String(b.model)}`,
        errorType: 'VALIDATION_MODEL',
      };
    }
    model = b.model;
  }

  return {
    ok: true,
    data: {
      text,
      sourceLanguage: srcRaw as 'auto' | LanguageCode,
      targetLanguage: tgtRaw as LanguageCode,
      fileData,
      model,
    },
  };
}

export interface ValidatedEvaluateLiveInput {
  inputText: string;
  modality: ModalityId;
  contextNotes?: string;
  fileData?: UploadedAttachment;
  model?: string;
  promptVersion?: string;
}

export function validateEvaluateLiveBody(
  body: unknown,
): ValidationOutcome<ValidatedEvaluateLiveInput> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false,
      status: 400,
      error: 'Request body must be a JSON object.',
      errorType: 'VALIDATION_INVALID_BODY',
    };
  }
  const b = body as Record<string, unknown>;
  if (typeof b.inputText !== 'string' || b.inputText.trim().length === 0) {
    return {
      ok: false,
      status: 400,
      error: 'inputText is required and cannot be empty.',
      errorType: 'VALIDATION_EMPTY_INPUT',
    };
  }
  const inputText = b.inputText.trim();
  if (inputText.length > MAX_INPUT_TEXT_CHARS) {
    return {
      ok: false,
      status: 413,
      error: `inputText exceeds ${MAX_INPUT_TEXT_CHARS} character limit.`,
      errorType: 'VALIDATION_TEXT_TOO_LONG',
    };
  }

  const modalityRaw = b.modality ?? 'text';
  if (typeof modalityRaw !== 'string') {
    return {
      ok: false,
      status: 400,
      error: 'modality must be a string.',
      errorType: 'VALIDATION_MODALITY',
    };
  }

  let fileData: UploadedAttachment | undefined;
  if (b.fileData !== undefined) {
    const check = validateAttachment(b.fileData);
    if (check.ok === false) {
      return {
        ok: false,
        status: check.status,
        error: check.error,
        errorType: 'FILE_VALIDATION_REJECTED',
      };
    }
    fileData = check.file;
  }

  const contextNotes =
    typeof b.contextNotes === 'string' && b.contextNotes.trim()
      ? b.contextNotes.trim().slice(0, MAX_CONTEXT_CHARS)
      : undefined;

  let model: string | undefined;
  if (b.model !== undefined && b.model !== '') {
    if (typeof b.model !== 'string' || !isSupportedModel(b.model)) {
      return {
        ok: false,
        status: 400,
        error: `Unsupported model: ${String(b.model)}`,
        errorType: 'VALIDATION_MODEL',
      };
    }
    model = b.model;
  }

  const promptVersion =
    typeof b.promptVersion === 'string' && b.promptVersion.trim()
      ? b.promptVersion.trim().slice(0, 64)
      : undefined;

  const modality: ModalityId = VALID_MODALITIES.includes(modalityRaw as ModalityId)
    ? (modalityRaw as ModalityId)
    : 'text';

  return {
    ok: true,
    data: {
      inputText,
      modality,
      contextNotes,
      fileData,
      model,
      promptVersion,
    },
  };
}

export interface ValidatedEvaluateRunInput {
  suiteName: string;
  runType: RunType;
  domain?: DomainId;
  modality?: ModalityId;
  model: string;
  promptVersion: string;
  customCases?: TestCase[];
  targets?: AccuracyTargets;
}

export function validateEvaluateRunBody(
  body: unknown,
): ValidationOutcome<ValidatedEvaluateRunInput> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false,
      status: 400,
      error: 'Request body must be a JSON object.',
      errorType: 'VALIDATION_INVALID_BODY',
    };
  }
  const b = body as Record<string, unknown>;
  const model = typeof b.model === 'string' && b.model ? b.model : 'gemini-4-hydrogen';
  if (!isSupportedModel(model)) {
    return {
      ok: false,
      status: 400,
      error: `Unsupported evaluation model: ${model}`,
      errorType: 'VALIDATION_MODEL',
    };
  }

  const runTypeRaw = b.runType ?? 'ALL';
  if (typeof runTypeRaw !== 'string' || !(VALID_RUN_TYPES as readonly string[]).includes(runTypeRaw)) {
    return {
      ok: false,
      status: 400,
      error: `Invalid runType: ${String(runTypeRaw)}`,
      errorType: 'VALIDATION_RUN_TYPE',
    };
  }

  let domain: DomainId | undefined;
  if (b.domain !== undefined && b.domain !== '') {
    if (typeof b.domain !== 'string' || !VALID_DOMAINS.includes(b.domain as DomainId)) {
      return {
        ok: false,
        status: 400,
        error: `Invalid domain filter: ${String(b.domain)}`,
        errorType: 'VALIDATION_DOMAIN',
      };
    }
    domain = b.domain as DomainId;
  }

  let modality: ModalityId | undefined;
  if (b.modality !== undefined && b.modality !== '') {
    if (typeof b.modality !== 'string' || !VALID_MODALITIES.includes(b.modality as ModalityId)) {
      return {
        ok: false,
        status: 400,
        error: `Invalid modality filter: ${String(b.modality)}`,
        errorType: 'VALIDATION_MODALITY',
      };
    }
    modality = b.modality as ModalityId;
  }

  let customCases: TestCase[] | undefined;
  if (b.customCases !== undefined) {
    if (!Array.isArray(b.customCases)) {
      return {
        ok: false,
        status: 400,
        error: 'customCases must be an array.',
        errorType: 'VALIDATION_CUSTOM_CASES',
      };
    }
    if (b.customCases.length > MAX_CUSTOM_CASES) {
      return {
        ok: false,
        status: 400,
        error: `customCases exceeds maximum batch size of ${MAX_CUSTOM_CASES}.`,
        errorType: 'VALIDATION_CUSTOM_CASES',
      };
    }
    if (b.customCases.length > 0) {
      const sanitizedCases: TestCase[] = [];
      for (const item of b.customCases) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          return {
            ok: false,
            status: 400,
            error: 'Each customCase must be an object.',
            errorType: 'VALIDATION_CUSTOM_CASES',
          };
        }
        const c = item as Record<string, unknown>;
        if (
          typeof c.id !== 'string' ||
          typeof c.title !== 'string' ||
          typeof c.inputText !== 'string' ||
          typeof c.expectedIntent !== 'string' ||
          !VALID_DOMAINS.includes(c.domain as DomainId) ||
          !VALID_DOMAINS.includes(c.expectedDomain as DomainId)
        ) {
          return {
            ok: false,
            status: 400,
            error: 'Invalid customCase item schema (id, title, inputText, domain, expectedDomain, expectedIntent required).',
            errorType: 'VALIDATION_CUSTOM_CASES',
          };
        }
        sanitizedCases.push({
          ...(c as unknown as TestCase),
          modality: VALID_MODALITIES.includes(c.modality as ModalityId)
            ? (c.modality as ModalityId)
            : 'text',
          secondaryDomains: Array.isArray(c.secondaryDomains)
            ? (c.secondaryDomains as DomainId[]).filter((sd) => VALID_DOMAINS.includes(sd))
            : [],
          expectedEntities: Array.isArray(c.expectedEntities)
            ? c.expectedEntities.map(String).slice(0, 40)
            : [],
          expectedVerificationStatus: VALID_VERIFICATION_STATUSES.includes(
            c.expectedVerificationStatus as (typeof VALID_VERIFICATION_STATUSES)[number],
          )
            ? (c.expectedVerificationStatus as (typeof VALID_VERIFICATION_STATUSES)[number])
            : 'PARTIALLY_SUPPORTED',
        });
      }
      customCases = sanitizedCases;
    }
  }

  const suiteName =
    typeof b.suiteName === 'string' && b.suiteName.trim()
      ? b.suiteName.trim().slice(0, 140)
      : 'JANSETU AI Comprehensive Evaluation';
  const promptVersion =
    typeof b.promptVersion === 'string' && b.promptVersion.trim()
      ? b.promptVersion.trim().slice(0, 64)
      : 'v1.1-high-recall';

  return {
    ok: true,
    data: {
      suiteName,
      runType: runTypeRaw as RunType,
      domain,
      modality,
      model,
      promptVersion,
      customCases,
      targets: b.targets && typeof b.targets === 'object' ? (b.targets as AccuracyTargets) : undefined,
    },
  };
}

export function validateExternalActionRequest(
  authHeader: string | undefined,
  body: unknown,
): ValidationOutcome<{ actionType: string; hasPayload: boolean }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required for external action execution.',
      errorType: 'AUTH_REQUIRED',
    };
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (token.length < 8) {
    return {
      ok: false,
      status: 401,
      error: 'Invalid or malformed authentication token.',
      errorType: 'AUTH_INVALID_TOKEN',
    };
  }
  const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<
    string,
    unknown
  >;
  if (b.userApproved !== true) {
    return {
      ok: false,
      status: 403,
      error:
        'Explicit user confirmation (userApproved: true) is mandatory before executing external actions.',
      errorType: 'APPROVAL_REQUIRED',
    };
  }
  if (typeof b.actionType !== 'string' || b.actionType.trim().length < 2) {
    return {
      ok: false,
      status: 400,
      error: 'actionType is required.',
      errorType: 'VALIDATION_ACTION_TYPE',
    };
  }

  return {
    ok: true,
    data: {
      actionType: b.actionType.trim().slice(0, 80),
      hasPayload: Boolean(b.payload),
    },
  };
}
