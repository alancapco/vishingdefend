import type { FastifyRequest } from 'fastify';
import type { WebSocket, RawData } from 'ws';
import { PrismaClient } from '@prisma/client';
import { logger } from '@/config/logger.js';
import { scribeRealtimeService, ScribeRealtimeSession } from '@/services/voice/scribe-realtime.service.js';
import { turnConfigService } from '@/services/simulation/turn-config.service.js';
import { turnPipelineService } from '@/services/simulation/turn-pipeline.service.js';
import { voiceService } from '@/services/voice/voice.service.js';
import { getCannedPhrase, REPAIR_PHRASES } from '@/config/phrases.js';
import {
  WsClientMessage,
  WsServerMessage,
  WsServerPartialMessage,
  WsServerCommittedMessage,
  WsServerClassifiedMessage,
  WsServerSpokenTextMessage,
  WsServerAudioMessage,
  WsServerDroppedMessage,
  WsServerCompleteMessage,
  WsServerErrorMessage,
} from '@/types/websocket.types.js';

/**
 * Simulation Stream Controller
 *
 * Handles WebSocket connections for real-time voice simulation.
 * Manages Scribe realtime STT, turn pipeline, and TTS streaming.
 */

interface SessionState {
  sessionId: string;
  scribeSession: ScribeRealtimeSession | null;
  partialText: string;
  repairTimer: NodeJS.Timeout | null;
  partialTimer: NodeJS.Timeout | null;
  lastActivityTime: number;
  clientTurnId: string | null;
}

export class SimulationStreamController {
  private prisma: PrismaClient;
  private sessions: Map<string, SessionState> = new Map();

  // Timer durations (milliseconds)
  private readonly REPAIR_TIMEOUT = 3500; // 3.5s with no STT output
  private readonly PARTIAL_TIMEOUT = 5000; // 5s with only partial text

  constructor() {
    this.prisma = new PrismaClient();
  }

  /**
   * Handle WebSocket connection for a simulation session.
   */
  async handleConnection(ws: WebSocket, request: FastifyRequest, sessionId: string): Promise<void> {
    logger.info({ sessionId, remoteAddress: request.ip }, 'WebSocket connection opened');

    try {
      // Load and validate session
      const session = await this.prisma.simulationSession.findUnique({
        where: { id: sessionId },
        include: { persona: true },
      });

      if (!session) {
        this.sendError(ws, 'Session not found', 'SESSION_NOT_FOUND');
        ws.close();
        return;
      }

      if (session.status !== 'ACTIVE') {
        this.sendError(ws, 'Session is not active', 'SESSION_INACTIVE');
        ws.close();
        return;
      }

      // Create turn config for this session
      turnConfigService.getOrCreate(sessionId);

      // Get language from persona
      const languageStyle = (session.persona.languageStyle as any)?.language || 'en';
      const languageCode = scribeRealtimeService.getLanguageCode(languageStyle);

      // Create Scribe realtime session
      const scribeSession = scribeRealtimeService.createSession({
        languageCode,
        onPartial: (text) => this.handlePartialTranscript(sessionId, text, ws),
        onCommitted: (text) => this.handleCommittedTranscript(sessionId, text, ws),
        onError: (error) => this.handleScribeError(sessionId, error, ws),
      });

      await scribeSession.connect();

      // Initialize session state
      const state: SessionState = {
        sessionId,
        scribeSession,
        partialText: '',
        repairTimer: null,
        partialTimer: null,
        lastActivityTime: Date.now(),
        clientTurnId: null,
      };

      this.sessions.set(sessionId, state);

      // Set up message handler
      ws.on('message', (data) => this.handleMessage(sessionId, data, ws));

      // Set up close handler
      ws.on('close', () => this.handleClose(sessionId));

      // Start repair timer (triggers if no audio received)
      this.startRepairTimer(state, ws);

      logger.info({ sessionId, languageCode }, 'WebSocket session initialized');

    } catch (error) {
      logger.error({ error, sessionId }, 'Error initializing WebSocket session');
      this.sendError(ws, 'Failed to initialize session', 'INIT_ERROR');
      ws.close();
    }
  }

  /**
   * Handle incoming WebSocket message from client.
   */
  private async handleMessage(sessionId: string, data: RawData, ws: WebSocket): Promise<void> {
    const state = this.sessions.get(sessionId);
    if (!state) return;

    try {
      const messageText = data.toString();
      const message = JSON.parse(messageText) as WsClientMessage;

      switch (message.type) {
        case 'audio':
          await this.handleAudioData(state, message.data, message.clientTurnId, ws);
          break;

        case 'config':
          this.handleConfigUpdate(state, message.patch);
          break;

        case 'commit':
          await this.handleCommit(state, ws);
          break;

        case 'close':
          this.handleClose(sessionId);
          ws.close();
          break;

        default:
          logger.warn({ sessionId, messageType: (message as any).type }, 'Unknown message type');
      }
    } catch (error) {
      logger.error({ error, sessionId }, 'Error handling WebSocket message');
      this.sendError(ws, 'Invalid message format', 'INVALID_MESSAGE');
    }
  }

  /**
   * Handle audio data from client.
   */
  private async handleAudioData(
    state: SessionState,
    base64Audio: string,
    clientTurnId: string | undefined,
    ws: WebSocket
  ): Promise<void> {
    if (!state.scribeSession) {
      logger.warn({ sessionId: state.sessionId }, 'No Scribe session available');
      return;
    }

    try {
      // Update activity time and reset repair timer
      state.lastActivityTime = Date.now();
      state.clientTurnId = clientTurnId || null;
      this.resetRepairTimer(state, ws);

      // Push audio to Scribe
      await state.scribeSession.pushAudio(base64Audio);

    } catch (error) {
      logger.error({ error, sessionId: state.sessionId }, 'Error processing audio');
      this.sendError(ws, 'Failed to process audio', 'AUDIO_ERROR');
    }
  }

  /**
   * Handle configuration update.
   */
  private handleConfigUpdate(state: SessionState, patch: Record<string, any>): void {
    try {
      turnConfigService.update(state.sessionId, patch);
      logger.info({ sessionId: state.sessionId, patch }, 'Turn config updated');
    } catch (error) {
      logger.error({ error, sessionId: state.sessionId }, 'Error updating config');
    }
  }

  /**
   * Handle manual commit.
   */
  private async handleCommit(state: SessionState, ws: WebSocket): Promise<void> {
    // Treat current partial text as committed
    if (state.partialText) {
      await this.handleCommittedTranscript(state.sessionId, state.partialText, ws);
    }
  }

  /**
   * Handle partial transcript from Scribe.
   */
  private handlePartialTranscript(sessionId: string, text: string, ws: WebSocket): void {
    const state = this.sessions.get(sessionId);
    if (!state) return;

    state.partialText = text;
    state.lastActivityTime = Date.now();

    // Forward to client
    const message: WsServerPartialMessage = {
      type: 'partial',
      text,
    };
    this.send(ws, message);

    // Reset repair timer (we have activity)
    this.resetRepairTimer(state, ws);

    // Start/reset partial timer (run pipeline if only partial for 5s)
    this.resetPartialTimer(state, ws);
  }

  /**
   * Handle committed transcript from Scribe.
   */
  private async handleCommittedTranscript(sessionId: string, text: string, ws: WebSocket): Promise<void> {
    const state = this.sessions.get(sessionId);
    if (!state) return;

    logger.info({ sessionId, text }, 'Committed transcript received');

    // Clear timers
    this.clearTimers(state);

    // Load session to get turn number
    const session = await this.prisma.simulationSession.findUnique({
      where: { id: sessionId },
      include: { persona: true },
    });

    if (!session) {
      this.sendError(ws, 'Session not found', 'SESSION_NOT_FOUND');
      return;
    }

    const turnNumber = session.turnCount + 1;

    // Send committed message
    const committedMsg: WsServerCommittedMessage = {
      type: 'committed',
      text,
      turnNumber,
    };
    this.send(ws, committedMsg);

    // Run turn pipeline
    try {
      const pipelineResult = await turnPipelineService.run({
        sessionId,
        utterance: text,
        clientTurnId: state.clientTurnId || undefined,
        voice: true,
      });

      // Send classified intent
      const classifiedMsg: WsServerClassifiedMessage = {
        type: 'classified',
        intent: pipelineResult.decision.intent,
        confidence: pipelineResult.decision.confidence,
      };
      this.send(ws, classifiedMsg);

      // Check if dropped
      if (pipelineResult.dropped) {
        const droppedMsg: WsServerDroppedMessage = {
          type: 'dropped',
          reason: 'superseded',
          turnNumber,
        };
        this.send(ws, droppedMsg);
        return;
      }

      // Send spoken text
      const spokenTextMsg: WsServerSpokenTextMessage = {
        type: 'spokenText',
        canonicalText: pipelineResult.canonicalText,
        spokenText: pipelineResult.spokenText,
        emotionTag: pipelineResult.emotionTag,
      };
      this.send(ws, spokenTextMsg);

      // Generate and send TTS audio
      const audioBuffer = await voiceService.synthesizeWithEmotion(
        pipelineResult.spokenText,
        session.persona
      );

      const audioMsg: WsServerAudioMessage = {
        type: 'audio',
        data: audioBuffer.toString('base64'),
      };
      this.send(ws, audioMsg);

      // Send complete message
      const completeMsg: WsServerCompleteMessage = {
        type: 'complete',
        isComplete: session.turnCount + 1 >= session.maxTurns,
      };
      this.send(ws, completeMsg);

      // Reset for next turn
      state.partialText = '';
      state.clientTurnId = null;
      this.startRepairTimer(state, ws);

    } catch (error) {
      logger.error({ error, sessionId }, 'Error processing committed transcript');
      this.sendError(ws, 'Failed to process turn', 'PIPELINE_ERROR');
    }
  }

  /**
   * Handle Scribe error.
   */
  private handleScribeError(sessionId: string, error: Error, ws: WebSocket): void {
    logger.error({ error, sessionId }, 'Scribe error');
    this.sendError(ws, 'Speech recognition error', 'SCRIBE_ERROR');
  }

  /**
   * Start repair timer (triggers if no activity).
   */
  private startRepairTimer(state: SessionState, ws: WebSocket): void {
    this.clearRepairTimer(state);

    state.repairTimer = setTimeout(async () => {
      logger.info({ sessionId: state.sessionId }, 'Repair timer triggered - generating repair phrase');

      // Generate canned repair phrase
      const session = await this.prisma.simulationSession.findUnique({
        where: { id: state.sessionId },
        include: { persona: true },
      });

      if (!session) return;

      const language = (session.persona.languageStyle as any)?.language || 'en';
      const repairPhrase = getCannedPhrase('REPAIR', language, REPAIR_PHRASES) || 'Hello? Are you still there?';

      // Send as spoken text
      const spokenTextMsg: WsServerSpokenTextMessage = {
        type: 'spokenText',
        canonicalText: repairPhrase,
        spokenText: repairPhrase,
        emotionTag: '[apologetic]',
      };
      this.send(ws, spokenTextMsg);

      // Generate TTS
      const audioBuffer = await voiceService.synthesizeWithEmotion(
        `[apologetic] ${repairPhrase}`,
        session.persona
      );

      const audioMsg: WsServerAudioMessage = {
        type: 'audio',
        data: audioBuffer.toString('base64'),
      };
      this.send(ws, audioMsg);

    }, this.REPAIR_TIMEOUT);
  }

  /**
   * Reset repair timer.
   */
  private resetRepairTimer(state: SessionState, ws: WebSocket): void {
    this.startRepairTimer(state, ws);
  }

  /**
   * Clear repair timer.
   */
  private clearRepairTimer(state: SessionState): void {
    if (state.repairTimer) {
      clearTimeout(state.repairTimer);
      state.repairTimer = null;
    }
  }

  /**
   * Reset partial timer (run pipeline if only partial for 5s).
   */
  private resetPartialTimer(state: SessionState, ws: WebSocket): void {
    if (state.partialTimer) {
      clearTimeout(state.partialTimer);
    }

    state.partialTimer = setTimeout(async () => {
      if (state.partialText) {
        logger.info({ sessionId: state.sessionId }, 'Partial timer triggered - running pipeline on partial text');
        await this.handleCommittedTranscript(state.sessionId, state.partialText, ws);
      }
    }, this.PARTIAL_TIMEOUT);
  }

  /**
   * Clear all timers.
   */
  private clearTimers(state: SessionState): void {
    this.clearRepairTimer(state);
    if (state.partialTimer) {
      clearTimeout(state.partialTimer);
      state.partialTimer = null;
    }
  }

  /**
   * Handle WebSocket close.
   */
  private async handleClose(sessionId: string): Promise<void> {
    logger.info({ sessionId }, 'WebSocket connection closed');

    const state = this.sessions.get(sessionId);
    if (!state) return;

    // Clear timers
    this.clearTimers(state);

    // Close Scribe session
    if (state.scribeSession) {
      await state.scribeSession.close();
    }

    // Clean up turn config (only when simulation completes, not on disconnect)
    // turnConfigService.delete(sessionId); // Keep config for reconnection

    // Remove session state
    this.sessions.delete(sessionId);
  }

  /**
   * Send message to client.
   */
  private send(ws: WebSocket, message: WsServerMessage): void {
    try {
      ws.send(JSON.stringify(message));
    } catch (error) {
      logger.error({ error, messageType: message.type }, 'Error sending WebSocket message');
    }
  }

  /**
   * Send error message to client.
   */
  private sendError(ws: WebSocket, message: string, code?: string): void {
    const errorMsg: WsServerErrorMessage = {
      type: 'error',
      message,
      code,
    };
    this.send(ws, errorMsg);
  }
}

export const simulationStreamController = new SimulationStreamController();
