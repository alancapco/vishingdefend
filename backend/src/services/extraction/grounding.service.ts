import { logger } from '@/config/logger.js';

export interface SourceSpan {
  messageId: string;
  turnNumber: number;
  startOffset: number;
  endOffset: number;
  rawText: string;
  context: string;
}

/**
 * Validates that a source span accurately references the transcript.
 * This ensures every artefact is grounded in actual conversation text.
 */
export function validateSourceSpan(
  span: SourceSpan,
  transcript: any[]
): boolean {
  // Find the referenced turn
  const turn = transcript.find((t) => t.turn === span.turnNumber);

  if (!turn) {
    logger.warn({
      turnNumber: span.turnNumber,
      transcriptLength: transcript.length,
    }, 'Source span references non-existent turn');
    return false;
  }

  const message = turn.message;

  // Validate offsets
  if (span.startOffset < 0 || span.endOffset > message.length) {
    logger.warn({
      startOffset: span.startOffset,
      endOffset: span.endOffset,
      messageLength: message.length,
    }, 'Source span offsets out of bounds');
    return false;
  }

  if (span.startOffset >= span.endOffset) {
    logger.warn({
      startOffset: span.startOffset,
      endOffset: span.endOffset,
    }, 'Invalid source span offsets');
    return false;
  }

  // Extract the actual text at the specified span
  const actualText = message.substring(span.startOffset, span.endOffset);

  // Check if the raw text matches (allowing for minor whitespace differences)
  const normalizedActual = actualText.trim().replace(/\s+/g, ' ');
  const normalizedExpected = span.rawText.trim().replace(/\s+/g, ' ');

  if (normalizedActual !== normalizedExpected) {
    logger.warn({
      expected: span.rawText,
      actual: actualText,
      turnNumber: span.turnNumber,
    }, 'Source span text mismatch');
    return false;
  }

  // Validate context (optional - context should contain the raw text)
  if (!span.context.includes(span.rawText)) {
    logger.warn({
      rawText: span.rawText,
      context: span.context,
    }, 'Source span context does not contain raw text');
    return false;
  }

  return true;
}

/**
 * Extract context around a source span for display purposes
 */
export function extractContext(
  message: string,
  startOffset: number,
  endOffset: number,
  contextRadius: number = 50
): string {
  const contextStart = Math.max(0, startOffset - contextRadius);
  const contextEnd = Math.min(message.length, endOffset + contextRadius);

  let context = message.substring(contextStart, contextEnd);

  // Add ellipsis if truncated
  if (contextStart > 0) {
    context = '...' + context;
  }
  if (contextEnd < message.length) {
    context = context + '...';
  }

  return context;
}
