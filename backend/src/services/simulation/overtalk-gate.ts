import { logger } from '@/config/logger.js';

/**
 * Overtalk Gate
 *
 * Manages utterance queuing during generation to prevent overtalk issues.
 * When the victim is generating a response, incoming scammer utterances are queued
 * and merged once the generation completes.
 */

interface QueueState {
  locked: boolean;
  queue: string[];
}

export class OvertalkGate {
  private sessions: Map<string, QueueState> = new Map();

  /**
   * Enqueue an utterance for a session.
   * If the session is locked (generating), append to queue.
   * Otherwise, lock the session and return the utterance.
   */
  enqueue(sessionId: string, utterance: string): { locked: boolean; merged: string | null } {
    const state = this.getOrCreateState(sessionId);

    if (state.locked) {
      // Already generating - queue this utterance
      state.queue.push(utterance);
      logger.debug({ sessionId, queueLength: state.queue.length }, 'Utterance queued during generation');
      return { locked: true, merged: null };
    }

    // Not locked - lock now and return utterance
    state.locked = true;
    logger.debug({ sessionId }, 'Session locked for generation');
    return { locked: false, merged: utterance };
  }

  /**
   * Release the lock and return merged queued utterances.
   * Returns null if no queued utterances.
   */
  release(sessionId: string): string | null {
    const state = this.sessions.get(sessionId);

    if (!state) {
      return null;
    }

    state.locked = false;

    if (state.queue.length === 0) {
      logger.debug({ sessionId }, 'Session unlocked, no queued utterances');
      return null;
    }

    // Merge queued utterances
    const merged = this.mergeUtterances(state.queue);
    state.queue = [];

    logger.info({ sessionId, queuedCount: state.queue.length, mergedLength: merged.length },
      'Session unlocked with queued utterances merged');

    return merged;
  }

  /**
   * Check if a session is currently locked.
   */
  isLocked(sessionId: string): boolean {
    const state = this.sessions.get(sessionId);
    return state?.locked || false;
  }

  /**
   * Clear state for a session (cleanup on session end).
   */
  clear(sessionId: string): void {
    const existed = this.sessions.delete(sessionId);
    if (existed) {
      logger.debug({ sessionId }, 'Cleared overtalk gate state for session');
    }
  }

  /**
   * Get or create state for a session.
   */
  private getOrCreateState(sessionId: string): QueueState {
    let state = this.sessions.get(sessionId);

    if (!state) {
      state = { locked: false, queue: [] };
      this.sessions.set(sessionId, state);
    }

    return state;
  }

  /**
   * Merge multiple utterances with space delimiter.
   * De-duplicate exact repeats.
   */
  private mergeUtterances(utterances: string[]): string {
    // Remove exact duplicates while preserving order
    const unique: string[] = [];
    const seen = new Set<string>();

    for (const utterance of utterances) {
      const trimmed = utterance.trim();
      if (trimmed && !seen.has(trimmed)) {
        unique.push(trimmed);
        seen.add(trimmed);
      }
    }

    return unique.join(' ');
  }
}

export const overtalkGate = new OvertalkGate();
