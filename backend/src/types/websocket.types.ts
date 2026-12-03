import { z } from 'zod';

/**
 * WebSocket Protocol Types for Real-time Voice Simulation
 *
 * Defines the message types exchanged between client and server
 * during live voice engagement sessions.
 */

// ============================================================================
// Client to Server Messages
// ============================================================================

export const WsClientAudioMessage = z.object({
  type: z.literal('audio'),
  data: z.string(), // base64 PCM 16kHz
  sampleRate: z.number().default(16000),
  clientTurnId: z.string().optional(),
});

export const WsClientConfigMessage = z.object({
  type: z.literal('config'),
  patch: z.record(z.any()), // Partial<TurnConfig>
});

export const WsClientCommitMessage = z.object({
  type: z.literal('commit'),
});

export const WsClientCloseMessage = z.object({
  type: z.literal('close'),
});

export const WsClientMessage = z.discriminatedUnion('type', [
  WsClientAudioMessage,
  WsClientConfigMessage,
  WsClientCommitMessage,
  WsClientCloseMessage,
]);

export type WsClientMessage = z.infer<typeof WsClientMessage>;

// ============================================================================
// Server to Client Messages
// ============================================================================

export interface WsServerPartialMessage {
  type: 'partial';
  text: string;
}

export interface WsServerCommittedMessage {
  type: 'committed';
  text: string;
  turnNumber: number;
}

export interface WsServerClassifiedMessage {
  type: 'classified';
  intent: string;
  confidence: number;
}

export interface WsServerSpokenTextMessage {
  type: 'spokenText';
  canonicalText: string;
  spokenText: string;
  emotionTag: string | null;
}

export interface WsServerAudioMessage {
  type: 'audio';
  data: string; // base64 MP3
}

export interface WsServerDroppedMessage {
  type: 'dropped';
  reason: string;
  turnNumber: number;
}

export interface WsServerCompleteMessage {
  type: 'complete';
  isComplete: boolean;
}

export interface WsServerErrorMessage {
  type: 'error';
  message: string;
  code?: string;
}

export type WsServerMessage =
  | WsServerPartialMessage
  | WsServerCommittedMessage
  | WsServerClassifiedMessage
  | WsServerSpokenTextMessage
  | WsServerAudioMessage
  | WsServerDroppedMessage
  | WsServerCompleteMessage
  | WsServerErrorMessage;
