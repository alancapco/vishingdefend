import { PrismaClient, VictimPersona } from '@prisma/client';
import { logger } from '@/config/logger.js';
import { PipelineResult, TurnState, TurnDecision } from '@/types/engagement.types.js';
import { overtalkGate } from './overtalk-gate.js';
import { turnConfigService } from './turn-config.service.js';
import { responseClassifierService } from './response-classifier.service.js';
import { VictimPersonaService } from './victim-persona.service.js';
import { replyShapingService } from './reply-shaping.service.js';
import { emotionPolicyService } from './emotion-policy.service.js';
import {
  getCannedPhrase,
  shouldUseCannedPhrase,
  STALL_PHRASES,
  REPAIR_PHRASES,
  CLOSE_PHRASES
} from '@/config/phrases.js';

/**
 * Turn Pipeline Service
 *
 * Orchestrates the complete victim response pipeline from intent classification
 * through text generation, shaping, emotion tagging, and TTS rendering.
 *
 * Pipeline order (from implementation plan section 3):
 * 1. Ingress and overtalk gate (904)
 * 2. Build turn state from committed messages only
 * 3. Classify intent with TypeSafe AI (fallback to rules)
 * 4. Choose response source: canned phrase or LLM generation (905a/905b)
 * 5. Extract artefacts from canonical generated text
 * 6. Truncate long sentences (906)
 * 7. Inject disfluencies into spoken text only (907)
 * 8. Attach emotion audio tags to spoken text
 * 9. Render TTS (908)
 * 10. Response controller (909): drop stale replies, repair history
 * 11. Persist message, extractions and counters; emit WS events
 */

interface PipelineInput {
  sessionId: string;
  utterance: string;
  clientTurnId?: string;
  voice?: boolean;
}

export class TurnPipelineService {
  private prisma: PrismaClient;
  private victimService: VictimPersonaService;

  constructor() {
    this.prisma = new PrismaClient();
    this.victimService = new VictimPersonaService();
  }

  /**
   * Run the complete turn pipeline.
   * Returns PipelineResult with canonical text, spoken text, decision, and drop status.
   */
  async run(input: PipelineInput): Promise<PipelineResult> {
    const startTime = Date.now();
    const { sessionId, utterance, clientTurnId, voice = false } = input;

    logger.info({ sessionId, utterance: utterance.substring(0, 50), clientTurnId, voice },
      'Starting turn pipeline');

    // Step 1: Overtalk gate - queue if already generating
    const gateResult = overtalkGate.enqueue(sessionId, utterance);
    if (gateResult.locked) {
      // Already generating - this utterance was queued
      return {
        canonicalText: '',
        spokenText: '',
        source: 'CANNED',
        decision: { intent: 'REPAIR', confidence: 1.0, rationale: 'Queued during generation' },
        emotionTag: null,
        dropped: true,
      };
    }

    try {
      // Step 2: Build turn state from committed messages only
      const { state, persona, latestCommittedTurn } = await this.buildTurnState(sessionId, utterance);

      // Get configuration
      const config = turnConfigService.getOrCreate(sessionId);

      // Step 3: Classify intent
      let decision: TurnDecision;
      if (config.classifierEnabled) {
        decision = await responseClassifierService.classifyTurn(state, persona);
      } else {
        // Fallback when classifier is disabled
        decision = {
          intent: 'PROBE',
          confidence: 0.5,
          rationale: 'Classifier disabled, using default intent',
        };
      }

      logger.info({ sessionId, intent: decision.intent, confidence: decision.confidence },
        'Intent classified');

      // Step 4: Choose response source - canned or LLM
      const languageStyle = (persona.languageStyle as any) || {};
      const language = languageStyle.language || 'en';

      let canonicalText: string;
      let source: 'CANNED' | 'LLM';

      if (config.cannedPhrases && shouldUseCannedPhrase(decision.intent, state.turnNumber, true)) {
        // Use canned phrase
        const phraseSet = decision.intent === 'REPAIR' ? REPAIR_PHRASES
          : decision.intent === 'STALL' ? STALL_PHRASES
          : CLOSE_PHRASES;

        canonicalText = getCannedPhrase(decision.intent, language, phraseSet) || '';

        if (!canonicalText) {
          // Fallback to LLM if no canned phrase available
          canonicalText = await this.generateLLMResponse(state, persona, decision);
          source = 'LLM';
        } else {
          source = 'CANNED';
        }

        logger.info({ sessionId, source, intent: decision.intent }, 'Using canned phrase');
      } else {
        // Use LLM generation
        canonicalText = await this.generateLLMResponse(state, persona, decision);
        source = 'LLM';
        logger.info({ sessionId, source, length: canonicalText.length }, 'Generated LLM response');
      }

      // Step 5: Extract artefacts from canonical text (before shaping)
      // This will be handled by SimulationService.runExtraction() after pipeline returns

      // Step 6: Truncate long sentences
      let spokenText = canonicalText;
      if (config.truncateLongSentences) {
        spokenText = replyShapingService.truncateLongSentences(canonicalText, config);
        logger.debug({ sessionId, original: canonicalText.length, truncated: spokenText.length },
          'Truncated long sentences');
      }

      // Step 7: Inject disfluencies into spoken text only
      if (config.injectDisfluencies) {
        const seed = `${sessionId}-${state.turnNumber}`;
        spokenText = replyShapingService.injectDisfluencies(spokenText, config, language, seed);
        logger.debug({ sessionId, disfluencyRate: config.disfluencyRate }, 'Injected disfluencies');
      }

      // Step 8: Attach emotion audio tags to spoken text
      let emotionTag: string | null = null;
      if (config.emotionTags && voice) {
        emotionTag = emotionPolicyService.tagFor(decision.intent, state.scenario, language);
        spokenText = emotionPolicyService.renderSpokenText(canonicalText, spokenText, emotionTag);
        logger.debug({ sessionId, emotionTag }, 'Attached emotion tags');
      }

      // Step 9: Render TTS (if voice mode)
      // This will be handled by the controller/WebSocket handler after pipeline returns

      // Step 10: Response controller - check for stale replies
      const dropped = config.responseController && clientTurnId
        ? this.isStale(clientTurnId, latestCommittedTurn, state.turnNumber)
        : false;

      if (dropped) {
        logger.warn({ sessionId, clientTurnId, latestCommittedTurn, currentTurn: state.turnNumber },
          'Reply dropped as stale - history will be repaired');
      }

      const pipelineTime = Date.now() - startTime;
      logger.info({ sessionId, pipelineTime, dropped, source, intent: decision.intent },
        'Turn pipeline completed');

      return {
        canonicalText,
        spokenText,
        source,
        decision,
        emotionTag,
        dropped,
      };

    } finally {
      // Always release the overtalk gate
      const queued = overtalkGate.release(sessionId);
      if (queued) {
        logger.info({ sessionId, queued: queued.substring(0, 50) },
          'Released overtalk gate with queued utterances - reprocess needed');
        // The controller should detect this and reprocess with the merged utterance
      }
    }
  }

  /**
   * Build turn state from committed messages only.
   */
  private async buildTurnState(sessionId: string, lastScammerMessage: string): Promise<{
    state: TurnState;
    persona: VictimPersona;
    latestCommittedTurn: number;
  }> {
    const session = await this.prisma.simulationSession.findUnique({
      where: { id: sessionId },
      include: {
        persona: true,
        messages: { orderBy: { turnNumber: 'asc' } },
      },
    });

    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    if (session.status !== 'ACTIVE') {
      throw new Error(`Session ${sessionId} is not active (status=${session.status})`);
    }

    const turnNumber = session.turnCount + 1;
    const latestCommittedTurn = session.messages.length > 0
      ? Math.max(...session.messages.map(m => m.turnNumber))
      : 0;

    // Build history from committed messages only
    const history = session.messages.map(m => ({
      sender: m.sender as 'SCAMMER' | 'VICTIM',
      content: m.content,
    }));

    const state: TurnState = {
      sessionId,
      turnNumber,
      scenario: this.getScenarioDescription(session.scenarioType),
      history,
      lastScammerMessage,
      latestCommittedTurn,
    };

    return { state, persona: session.persona, latestCommittedTurn };
  }

  /**
   * Generate LLM response using VictimPersonaService with the classified intent.
   */
  private async generateLLMResponse(
    state: TurnState,
    persona: VictimPersona,
    decision: TurnDecision
  ): Promise<string> {
    return this.victimService.generateVictimResponse({
      persona,
      scenario: state.scenario,
      conversationHistory: state.history,
      turnNumber: state.turnNumber,
    }, decision);
  }

  /**
   * Check if a reply is stale based on client turn ID and latest committed turn.
   * This implements the response controller (909) drop logic.
   */
  private isStale(_clientTurnId: string, latestCommittedTurn: number, currentTurn: number): boolean {
    // Simple staleness check: if another turn was committed after this one started, drop it
    // In a real implementation, clientTurnId would encode the turn number
    // For now, check if latestCommittedTurn advanced past currentTurn
    return latestCommittedTurn >= currentTurn;
  }

  /**
   * Get human-readable scenario description from scenario type.
   */
  private getScenarioDescription(scenarioType: string): string {
    const descriptions: Record<string, string> = {
      INVESTMENT_OPPORTUNITY: 'INVESTMENT_OPPORTUNITY: High-return investment scam promising unrealistic profits',
      TAX_AUTHORITY: 'TAX_AUTHORITY: Impersonation of tax authority demanding immediate payment',
      TECH_SUPPORT: 'TECH_SUPPORT: Tech support scam claiming computer has virus or security issue',
      URGENT_TRANSFER: 'URGENT_TRANSFER: Urgent request to transfer money for emergency',
    };

    return descriptions[scenarioType] || `${scenarioType}: Scam scenario`;
  }
}

export const turnPipelineService = new TurnPipelineService();
