import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { logger } from '@/config/logger.js';
import { env } from '@/config/env.js';

/**
 * Scribe Realtime Service
 *
 * Wrapper for ElevenLabs Scribe v3 Live (realtime speech-to-text).
 * Uses CommitStrategy.VAD for automatic voice activity detection.
 */

interface ScribeConfig {
  languageCode: 'en' | 'yue' | 'zh'; // en, yue (Cantonese), zh (Mandarin)
  onPartial?: (text: string) => void;
  onCommitted?: (text: string) => void;
  onError?: (error: Error) => void;
}

export class ScribeRealtimeSession {
  private client: ElevenLabsClient;
  private connection: any; // ScribeRealtimeConnection from SDK
  private config: ScribeConfig;
  private isConnected: boolean = false;

  constructor(config: ScribeConfig) {
    const apiKey = env.ELEVENLABS_API_KEY;
    if (!apiKey) {
      throw new Error('ELEVENLABS_API_KEY not configured');
    }

    this.client = new ElevenLabsClient({ apiKey });
    this.config = config;
  }

  /**
   * Connect to Scribe realtime with VAD commit strategy.
   */
  async connect(): Promise<void> {
    try {
      // Connect using Scribe v3 Live with VAD
      this.connection = await this.client.speechToText.realtime.connect({
        modelId: 'scribe_v3_live',
        audioFormat: 'pcm_16000' as any, // PCM 16kHz
        sampleRate: 16000,
        commitStrategy: 'VAD' as any, // Voice Activity Detection
        vadSilenceThresholdSecs: 0.4,
        minSpeechDurationMs: 100,
        minSilenceDurationMs: 100,
        languageCode: this.config.languageCode,
        noVerbatim: false, // Preserve scammer disfluencies
      });

      this.isConnected = true;

      // Set up event handlers
      this.connection.on('PARTIAL_TRANSCRIPT', (event: any) => {
        const text = event.text || '';
        logger.debug({ text, length: text.length }, 'Partial transcript received');
        this.config.onPartial?.(text);
      });

      this.connection.on('COMMITTED_TRANSCRIPT', (event: any) => {
        const text = event.text || '';
        logger.info({ text, length: text.length }, 'Committed transcript received');
        this.config.onCommitted?.(text);
      });

      this.connection.on('error', (error: any) => {
        logger.error({ error }, 'Scribe realtime error');
        this.config.onError?.(error);
      });

      logger.info({ languageCode: this.config.languageCode }, 'Scribe realtime connected');
    } catch (error) {
      logger.error({ error }, 'Failed to connect to Scribe realtime');
      throw error;
    }
  }

  /**
   * Push audio data (base64 PCM 16kHz).
   */
  async pushAudio(base64Audio: string): Promise<void> {
    if (!this.isConnected || !this.connection) {
      throw new Error('Scribe session not connected');
    }

    try {
      // Decode base64 to buffer
      const buffer = Buffer.from(base64Audio, 'base64');
      await this.connection.sendAudio(buffer);
    } catch (error) {
      logger.error({ error }, 'Failed to send audio to Scribe');
      throw error;
    }
  }

  /**
   * Close the connection.
   */
  async close(): Promise<void> {
    if (this.connection) {
      try {
        await this.connection.close();
        this.isConnected = false;
        logger.info('Scribe realtime connection closed');
      } catch (error) {
        logger.error({ error }, 'Error closing Scribe connection');
      }
    }
  }

  /**
   * Check if connected.
   */
  getIsConnected(): boolean {
    return this.isConnected;
  }
}

/**
 * Factory for creating Scribe realtime sessions.
 */
export class ScribeRealtimeService {
  /**
   * Create a new realtime STT session.
   */
  createSession(config: ScribeConfig): ScribeRealtimeSession {
    return new ScribeRealtimeSession(config);
  }

  /**
   * Map language style to Scribe language code.
   */
  getLanguageCode(languageStyle: string): 'en' | 'yue' | 'zh' {
    if (languageStyle === 'zh-HK') return 'yue'; // Cantonese
    if (languageStyle === 'zh-CN') return 'zh'; // Mandarin
    return 'en'; // English default
  }
}

export const scribeRealtimeService = new ScribeRealtimeService();
