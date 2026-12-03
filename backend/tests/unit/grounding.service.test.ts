import { describe, it, expect } from 'vitest';
import { validateSourceSpan } from '@/services/extraction/grounding.service.js';

describe('Grounding Service', () => {
  describe('validateSourceSpan', () => {
    const mockTranscript = [
      {
        turn: 1,
        role: 'scammer',
        message: 'Your account 123-456789-001 has been compromised.',
      },
      {
        turn: 2,
        role: 'persona',
        message: 'What should I do?',
      },
    ];

    it('should validate a correct source span', () => {
      const span = {
        messageId: 'msg-1',
        turnNumber: 1,
        startOffset: 13,
        endOffset: 28,
        rawText: '123-456789-001',
        context: 'Your account 123-456789-001 has been',
      };

      const result = validateSourceSpan(span, mockTranscript);

      expect(result).toBe(true);
    });

    it('should reject span with non-existent turn', () => {
      const span = {
        messageId: 'msg-99',
        turnNumber: 99,
        startOffset: 0,
        endOffset: 10,
        rawText: 'test',
        context: 'test',
      };

      const result = validateSourceSpan(span, mockTranscript);

      expect(result).toBe(false);
    });

    it('should reject span with invalid offsets', () => {
      const span = {
        messageId: 'msg-1',
        turnNumber: 1,
        startOffset: 100,
        endOffset: 200,
        rawText: 'test',
        context: 'test',
      };

      const result = validateSourceSpan(span, mockTranscript);

      expect(result).toBe(false);
    });

    it('should reject span with text mismatch', () => {
      const span = {
        messageId: 'msg-1',
        turnNumber: 1,
        startOffset: 13,
        endOffset: 28,
        rawText: 'wrong-text',
        context: 'Your account wrong-text has been',
      };

      const result = validateSourceSpan(span, mockTranscript);

      expect(result).toBe(false);
    });

    it('should handle whitespace normalization', () => {
      const span = {
        messageId: 'msg-1',
        turnNumber: 1,
        startOffset: 13,
        endOffset: 28,
        rawText: '123-456789-001',
        context: 'Your account  123-456789-001  has been',
      };

      const result = validateSourceSpan(span, mockTranscript);

      expect(result).toBe(true);
    });
  });
});
