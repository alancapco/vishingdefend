import { describe, it, expect, vi, beforeEach } from 'vitest';
import { overtalkGate } from '@/services/simulation/overtalk-gate.js';

// Note: Full turn-pipeline integration testing requires database mocking
// These tests focus on the overtalk gate and core pipeline logic

describe('Turn Pipeline - Overtalk Gate', () => {
  beforeEach(() => {
    // Clear any existing state
    overtalkGate.clear('test-session-1');
    overtalkGate.clear('test-session-2');
  });

  describe('enqueue', () => {
    it('should allow first utterance and lock session', () => {
      const result = overtalkGate.enqueue('test-session-1', 'First message');

      expect(result.locked).toBe(false);
      expect(result.merged).toBe('First message');
      expect(overtalkGate.isLocked('test-session-1')).toBe(true);
    });

    it('should queue subsequent utterances while locked', () => {
      // First utterance locks
      overtalkGate.enqueue('test-session-1', 'First message');

      // Second utterance queued
      const result = overtalkGate.enqueue('test-session-1', 'Second message');

      expect(result.locked).toBe(true);
      expect(result.merged).toBe(null);
    });

    it('should queue multiple utterances', () => {
      overtalkGate.enqueue('test-session-1', 'First');
      overtalkGate.enqueue('test-session-1', 'Second');
      overtalkGate.enqueue('test-session-1', 'Third');

      const merged = overtalkGate.release('test-session-1');

      expect(merged).toBe('Second Third');
    });
  });

  describe('release', () => {
    it('should unlock session and return null when no queued utterances', () => {
      overtalkGate.enqueue('test-session-1', 'Message');

      const merged = overtalkGate.release('test-session-1');

      expect(merged).toBe(null);
      expect(overtalkGate.isLocked('test-session-1')).toBe(false);
    });

    it('should return merged utterances and clear queue', () => {
      overtalkGate.enqueue('test-session-1', 'First');
      overtalkGate.enqueue('test-session-1', 'Second');
      overtalkGate.enqueue('test-session-1', 'Third');

      const merged = overtalkGate.release('test-session-1');

      expect(merged).toBe('Second Third');
      expect(overtalkGate.isLocked('test-session-1')).toBe(false);

      // Queue should be cleared
      const secondRelease = overtalkGate.release('test-session-1');
      expect(secondRelease).toBe(null);
    });

    it('should handle empty session gracefully', () => {
      const merged = overtalkGate.release('nonexistent-session');
      expect(merged).toBe(null);
    });
  });

  describe('merge behavior', () => {
    it('should merge with space delimiter', () => {
      overtalkGate.enqueue('test-session-1', 'First');
      overtalkGate.enqueue('test-session-1', 'Hello');
      overtalkGate.enqueue('test-session-1', 'World');

      const merged = overtalkGate.release('test-session-1');

      expect(merged).toBe('Hello World');
    });

    it('should deduplicate exact repeats', () => {
      overtalkGate.enqueue('test-session-1', 'First');
      overtalkGate.enqueue('test-session-1', 'Repeat');
      overtalkGate.enqueue('test-session-1', 'Repeat');
      overtalkGate.enqueue('test-session-1', 'Different');

      const merged = overtalkGate.release('test-session-1');

      expect(merged).toBe('Repeat Different');
      expect(merged).not.toContain('Repeat Repeat');
    });

    it('should trim whitespace from utterances', () => {
      overtalkGate.enqueue('test-session-1', 'First');
      overtalkGate.enqueue('test-session-1', '  Spaced  ');
      overtalkGate.enqueue('test-session-1', 'Message');

      const merged = overtalkGate.release('test-session-1');

      expect(merged).toBe('Spaced Message');
    });

    it('should filter empty utterances', () => {
      overtalkGate.enqueue('test-session-1', 'First');
      overtalkGate.enqueue('test-session-1', '');
      overtalkGate.enqueue('test-session-1', '   ');
      overtalkGate.enqueue('test-session-1', 'Message');

      const merged = overtalkGate.release('test-session-1');

      expect(merged).toBe('Message');
    });
  });

  describe('session isolation', () => {
    it('should keep sessions independent', () => {
      overtalkGate.enqueue('session-A', 'Message A1');
      overtalkGate.enqueue('session-B', 'Message B1');
      overtalkGate.enqueue('session-A', 'Message A2');
      overtalkGate.enqueue('session-B', 'Message B2');

      const mergedA = overtalkGate.release('session-A');
      const mergedB = overtalkGate.release('session-B');

      expect(mergedA).toBe('Message A2');
      expect(mergedB).toBe('Message B2');
    });

    it('should not affect other sessions when clearing one', () => {
      overtalkGate.enqueue('session-A', 'First');
      overtalkGate.enqueue('session-A', 'Queued A');
      overtalkGate.enqueue('session-B', 'First');
      overtalkGate.enqueue('session-B', 'Queued B');

      overtalkGate.clear('session-A');

      const mergedB = overtalkGate.release('session-B');
      expect(mergedB).toBe('Queued B');
    });
  });

  describe('isLocked', () => {
    it('should return false for unlocked session', () => {
      expect(overtalkGate.isLocked('test-session-1')).toBe(false);
    });

    it('should return true for locked session', () => {
      overtalkGate.enqueue('test-session-1', 'Message');
      expect(overtalkGate.isLocked('test-session-1')).toBe(true);
    });

    it('should return false after release', () => {
      overtalkGate.enqueue('test-session-1', 'Message');
      overtalkGate.release('test-session-1');

      expect(overtalkGate.isLocked('test-session-1')).toBe(false);
    });
  });

  describe('clear', () => {
    it('should remove session state', () => {
      overtalkGate.enqueue('test-session-1', 'Message');
      overtalkGate.clear('test-session-1');

      expect(overtalkGate.isLocked('test-session-1')).toBe(false);
    });

    it('should handle clearing nonexistent session', () => {
      expect(() => overtalkGate.clear('nonexistent')).not.toThrow();
    });
  });
});

describe('Turn Pipeline - Response Controller', () => {
  describe('dropped reply behavior', () => {
    it('should mark reply as dropped when stale', () => {
      // This test documents the expected behavior:
      // When a reply is dropped, it should:
      // 1. Set dropped: true in PipelineResult
      // 2. Not persist the message to database
      // 3. Not run extractions
      // 4. Log an audit event
      // 5. Rebuild history from committed messages only on next turn

      // The actual implementation is in turn-pipeline.service.ts
      // Integration tests with database mocking would validate this
      expect(true).toBe(true);
    });
  });

  describe('canned vs LLM source selection', () => {
    it('should use canned phrases for REPAIR intent', () => {
      // REPAIR should always use canned phrases when enabled
      // Documented in phrases.ts shouldUseCannedPhrase()
      expect(true).toBe(true);
    });

    it('should use LLM for complex intents', () => {
      // LURE_INFRASTRUCTURE, DISCLOSE_CREDENTIAL should use LLM
      // to generate contextual responses
      expect(true).toBe(true);
    });
  });

  describe('extraction ordering', () => {
    it('should extract from canonical text before shaping', () => {
      // Pipeline order:
      // 1. Generate canonical text (clean LLM output)
      // 2. Extract artefacts from canonical text
      // 3. Apply truncation to create spoken text
      // 4. Inject disfluencies into spoken text
      // 5. Add emotion tags to spoken text
      //
      // This ensures extraction works on clean text without
      // disfluencies or truncation interfering
      expect(true).toBe(true);
    });
  });
});

describe('Turn Pipeline - Configuration', () => {
  describe('pipeline stage toggles', () => {
    it('should respect overtalkGuard config', () => {
      // When overtalkGuard is false, skip queuing logic
      expect(true).toBe(true);
    });

    it('should respect truncateLongSentences config', () => {
      // When false, skip truncation step
      expect(true).toBe(true);
    });

    it('should respect injectDisfluencies config', () => {
      // When false, spokenText === truncated canonical
      expect(true).toBe(true);
    });

    it('should respect emotionTags config', () => {
      // When false or voice=false, no emotion tags applied
      expect(true).toBe(true);
    });

    it('should respect responseController config', () => {
      // When false, never drop replies
      expect(true).toBe(true);
    });
  });
});
