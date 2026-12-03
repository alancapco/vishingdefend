export const APP_NAME = 'ThreatDefend';
export const API_VERSION = 'v1';

export const RAIL_WIDTH = 56;
export const PANEL_WIDTH = 240;

export const VERIFICATION_STATES = {
  EXTRACTED: 'extracted',
  REVIEWED: 'reviewed',
  VERIFIED: 'verified',
  REJECTED: 'rejected',
  WITHDRAWN: 'withdrawn',
} as const;

export const MISSION_STATES = {
  IDLE: 'idle',
  ASSIGNED: 'assigned',
  ENGAGING: 'engaging',
  EXTRACTING: 'extracting',
  AWAITING_ADJUDICATION: 'awaiting_adjudication',
  VERIFIED: 'verified',
  EXPORTED: 'exported',
  COMPLETED: 'completed',
  HALTED: 'halted',
  FAILED: 'failed',
} as const;

export const ARTEFACT_TYPES = {
  ACCOUNT: 'account',
  WALLET: 'wallet',
  URL: 'url',
  HANDLE: 'handle',
  SCRIPT: 'script',
  EMAIL: 'email',
  PHONE: 'phone',
  PAYMENT_DETAIL: 'payment_detail',
} as const;

export const CASE_STATUS = {
  OPEN: 'open',
  IN_PROGRESS: 'in_progress',
  AWAITING_REVIEW: 'awaiting_review',
  COMPLETED: 'completed',
  CLOSED: 'closed',
} as const;

export const USER_ROLES = {
  ANALYST: 'analyst',
  OPS_LEAD: 'ops_lead',
  DEMO_OPERATOR: 'demo_operator',
  VIEWER: 'viewer',
} as const;
