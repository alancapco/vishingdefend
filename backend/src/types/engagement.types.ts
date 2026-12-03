import { z } from 'zod';

/**
 * Turn intent classifications for the engagement pipeline.
 * Each intent represents a specific lure strategy in the scam-baiting interaction.
 */
export const TurnIntent = z.enum([
  'PROBE',
  'STALL',
  'REPEAT_FOR_DETAIL',
  'LURE_INFRASTRUCTURE',
  'DISCLOSE_CREDENTIAL',
  'REPAIR',
  'CLOSE',
]);

export type TurnIntent = z.infer<typeof TurnIntent>;

/**
 * Per-session configuration for the turn pipeline.
 * Controls which pipeline stages are active and their parameters.
 */
export const TurnConfig = z.object({
  overtalkGuard: z.boolean().default(true),
  cannedPhrases: z.boolean().default(true),
  truncateLongSentences: z.boolean().default(true),
  injectDisfluencies: z.boolean().default(true),
  disfluencyRate: z.number().min(0).max(1).default(0.12),
  maxLongSentences: z.number().int().default(2),
  minWordsForLongSentence: z.number().int().default(12),
  responseController: z.boolean().default(true),
  emotionTags: z.boolean().default(true),
  classifierEnabled: z.boolean().default(true),
});

export type TurnConfig = z.infer<typeof TurnConfig>;

/**
 * Result of intent classification.
 * Contains the chosen intent, confidence score, and optional distribution.
 */
export const TurnDecision = z.object({
  intent: TurnIntent,
  confidence: z.number(),
  rationale: z.string(),
  distribution: z.record(z.number()).optional(),
});

export type TurnDecision = z.infer<typeof TurnDecision>;

/**
 * State snapshot for a single turn in the conversation.
 * Built from committed messages only.
 */
export const TurnState = z.object({
  sessionId: z.string(),
  turnNumber: z.number(),
  scenario: z.string(),
  history: z.array(
    z.object({
      sender: z.enum(['SCAMMER', 'VICTIM']),
      content: z.string(),
    })
  ),
  lastScammerMessage: z.string(),
  latestCommittedTurn: z.number(),
});

export type TurnState = z.infer<typeof TurnState>;

/**
 * Complete result of running the turn pipeline.
 * Contains both canonical (clean) and spoken (shaped) text variants.
 */
export const PipelineResult = z.object({
  canonicalText: z.string(),
  spokenText: z.string(),
  source: z.enum(['CANNED', 'LLM']),
  decision: TurnDecision,
  emotionTag: z.string().nullable(),
  dropped: z.boolean(),
});

export type PipelineResult = z.infer<typeof PipelineResult>;
