import { logger } from '@/config/logger.js';
import { TurnConfig } from '@/types/engagement.types.js';

/**
 * Turn Configuration Service
 *
 * Manages per-session pipeline configuration in memory.
 * Controls which pipeline stages are active and their parameters.
 */
export class TurnConfigService {
  private configs: Map<string, TurnConfig> = new Map();

  /**
   * Get configuration for a session, creating default if none exists.
   */
  getOrCreate(sessionId: string): TurnConfig {
    let config = this.configs.get(sessionId);

    if (!config) {
      // Parse default config from Zod schema
      config = TurnConfig.parse({});
      this.configs.set(sessionId, config);
      logger.debug({ sessionId }, 'Created default turn config for session');
    }

    return config;
  }

  /**
   * Update configuration for a session with partial patch.
   */
  update(sessionId: string, patch: Partial<TurnConfig>): TurnConfig {
    const current = this.getOrCreate(sessionId);
    const updated = TurnConfig.parse({ ...current, ...patch });

    this.configs.set(sessionId, updated);
    logger.info({ sessionId, patch }, 'Updated turn config for session');

    return updated;
  }

  /**
   * Delete configuration for a session (cleanup on session end).
   */
  delete(sessionId: string): void {
    const existed = this.configs.delete(sessionId);
    if (existed) {
      logger.debug({ sessionId }, 'Deleted turn config for session');
    }
  }

  /**
   * Get current config count (for monitoring).
   */
  getActiveCount(): number {
    return this.configs.size;
  }

  /**
   * Clear all configs (for testing or restart).
   */
  clear(): void {
    const count = this.configs.size;
    this.configs.clear();
    logger.info({ count }, 'Cleared all turn configs');
  }
}

export const turnConfigService = new TurnConfigService();
