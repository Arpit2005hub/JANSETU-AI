import { DomainId, ModalityId, VerificationStatus } from '../types/evaluation.ts';

export const VALID_DOMAINS: readonly DomainId[] = [
  'healthcare',
  'agriculture',
  'traffic',
  'emergency',
  'civic',
  'news',
  'education',
] as const;

export const VALID_MODALITIES: readonly ModalityId[] = [
  'text',
  'voice',
  'image',
  'pdf',
  'context_fusion',
] as const;

export const VALID_VERIFICATION_STATUSES: readonly VerificationStatus[] = [
  'VERIFIED_SOURCE',
  'PARTIALLY_SUPPORTED',
  'UNVERIFIED',
  'CONFLICTING_INFORMATION',
  'SOURCE_UNAVAILABLE',
] as const;

export const VALID_RUN_TYPES = [
  'ALL',
  'DOMAIN',
  'MULTIMODAL',
  'ACCURACY',
  'PERFORMANCE',
  'SECURITY',
  'CUSTOM',
  'SINGLE',
] as const;

export const VALID_PERFORMANCE_PROFILES = [
  'load',
  'stress',
  'spike',
  'endurance',
  'concurrent',
  'large_document',
] as const;
