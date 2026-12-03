import { z } from 'zod';

// ============================================================================
// API REQUEST/RESPONSE TYPES
// ============================================================================

export const ApiResponseSchema = z.object({
  success: z.boolean(),
  data: z.any().optional(),
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.any().optional(),
  }).optional(),
  meta: z.object({
    requestId: z.string(),
    timestamp: z.string(),
  }),
});

export type ApiResponse<T = any> = {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  meta: {
    requestId: string;
    timestamp: string;
  };
};

// ============================================================================
// CASE TYPES
// ============================================================================

export const CreateCaseSchema = z.object({
  sourceType: z.enum(['URL', 'SMS', 'SCREENSHOT', 'CUSTOMER_SERVICE_HANDLE', 'APP_PACKAGE']),
  sourceChannel: z.string().min(1),
  submitterRole: z.string().min(1),
  originalArtifact: z.string().min(1),
  detectedAt: z.string().datetime(),
  brandType: z.enum(['WEBSITE', 'SMS', 'APP', 'CUSTOMER_SERVICE']),
  targetBank: z.string().min(1),
});

export type CreateCaseRequest = z.infer<typeof CreateCaseSchema>;

export const UpdateCaseStatusSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'AWAITING_REVIEW', 'COMPLETED', 'CLOSED']),
});

export type UpdateCaseStatusRequest = z.infer<typeof UpdateCaseStatusSchema>;

// ============================================================================
// MISSION TYPES
// ============================================================================

export const CreateMissionSchema = z.object({
  caseId: z.string().uuid(),
  personaId: z.string().uuid(),
  targetId: z.string().uuid(),
  extractionGoal: z.enum(['MULE_ACCOUNT', 'WALLET', 'URL', 'HANDLE', 'SCRIPT', 'ALL']),
  maxTurns: z.number().int().min(1).max(50).default(10),
});

export type CreateMissionRequest = z.infer<typeof CreateMissionSchema>;

// ============================================================================
// ARTEFACT TYPES
// ============================================================================

export const AdjudicateArtefactSchema = z.object({
  decision: z.enum(['ACCEPT', 'EDIT', 'REJECT']),
  reason: z.string().min(1),
  editedValue: z.string().optional(),
});

export type AdjudicateArtefactRequest = z.infer<typeof AdjudicateArtefactSchema>;

// ============================================================================
// AUTH TYPES
// ============================================================================

export const LoginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export type LoginRequest = z.infer<typeof LoginSchema>;

export type AuthResponse = {
  token: string;
  refreshToken: string;
  user: {
    id: string;
    username: string;
    email: string;
    role: string;
  };
};
