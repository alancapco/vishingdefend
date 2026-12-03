import { logger } from '@/config/logger.js';
import { typeSafeService } from '@/services/adjudication/typesafe.service.js';
import type { TypeSafeChoiceQuestion } from '@/services/adjudication/typesafe.service.js';
import type { VictimPersona } from '@prisma/client';
import { TurnDecision, TurnIntent, TurnState } from '@/types/engagement.types.js';

/**
 * Response Classifier Service
 *
 * Decides the victim's response intent using TypeSafe AI classification,
 * with fallback to deterministic rules when the API is unavailable.
 *
 * Intent definitions describe lure objectives, not defensive behavior.
 */
export class ResponseClassifierService {
  /**
   * Classify the turn to determine the victim's response intent.
   * Uses TypeSafe AI with fallback to rule-based classification.
   */
  async classifyTurn(state: TurnState, persona: VictimPersona): Promise<TurnDecision> {
    try {
      const decision = await this.classifyWithTypeSafe(state, persona);
      logger.debug({ sessionId: state.sessionId, turnNumber: state.turnNumber, intent: decision.intent },
        'Turn classified via TypeSafe');
      return decision;
    } catch (error) {
      logger.warn({ error, sessionId: state.sessionId, turnNumber: state.turnNumber },
        'TypeSafe classification failed, falling back to rules');
      return this.classifyWithRules(state, persona);
    }
  }

  /**
   * Classify using TypeSafe AI choice primitive.
   * Intent criteria describe lure objectives, not defensiveness.
   */
  private async classifyWithTypeSafe(state: TurnState, persona: VictimPersona): Promise<TurnDecision> {
    const question: TypeSafeChoiceQuestion = {
      id: `turn_intent_${state.sessionId}_${state.turnNumber}`,
      instructions: `Determine the victim's response intent in this scam-baiting interaction.

The victim is a simulation designed to lure information from the scammer.
Choose the intent that best advances the investigation objective.

Recent conversation context:
${this.formatHistory(state.history.slice(-4))}

Scammer's latest message: "${state.lastScammerMessage}"

Scenario: ${state.scenario}
Turn number: ${state.turnNumber}
Victim profile: ${this.describePersona(persona)}`,
      state: {
        scenario: state.scenario,
        turnNumber: state.turnNumber,
        lastScammerMessage: state.lastScammerMessage,
        historyLength: state.history.length,
        personaTrust: persona.trustLevel,
        personaTechLiteracy: persona.techLiteracy,
      },
      criteria: [
        {
          value: 'PROBE',
          definition: 'Show interest and ask for one concrete detail about the scammer\'s claims. Appropriate when establishing rapport or following up on vague statements.',
        },
        {
          value: 'STALL',
          definition: 'Hesitate or express confusion to make the scammer repeat or elaborate. Buys time and can reveal inconsistencies in the scam narrative.',
        },
        {
          value: 'REPEAT_FOR_DETAIL',
          definition: 'Explicitly ask the scammer to repeat a specific detail: account number, wallet address, reference number, or deadline. Captures actionable infrastructure identifiers.',
        },
        {
          value: 'LURE_INFRASTRUCTURE',
          definition: 'Ask for scammer-side payment rails, reference numbers, wallet addresses, or contact handles. Primary objective for capturing fraud infrastructure.',
        },
        {
          value: 'DISCLOSE_CREDENTIAL',
          definition: 'Offer a fictional victim detail to build trust and encourage the scammer to reciprocate with their own infrastructure. Use strategically after establishing rapport.',
        },
        {
          value: 'REPAIR',
          definition: 'Recover from silence, a partial utterance, or a conversational dead-end. Re-engages the scammer when the dialogue has stalled.',
        },
        {
          value: 'CLOSE',
          definition: 'Natural exit when the scenario is exhausted, maximum turns reached, or further engagement yields diminishing returns.',
        },
      ],
    };

    const response = await typeSafeService.classify(question);

    // Validate the answer is a valid TurnIntent
    const intentResult = TurnIntent.safeParse(response.answer);
    if (!intentResult.success) {
      throw new Error(`Invalid intent returned from TypeSafe: ${response.answer}`);
    }

    return {
      intent: intentResult.data,
      confidence: response.confidence || 0.5,
      rationale: `TypeSafe classification based on conversation context and scenario objectives`,
      distribution: response.distribution,
    };
  }

  /**
   * Fallback rule-based classification.
   * Uses turn number, persona characteristics, and scenario type.
   */
  private classifyWithRules(state: TurnState, persona: VictimPersona): TurnDecision {
    const { turnNumber, scenario, lastScammerMessage } = state;

    logger.info({ sessionId: state.sessionId, turnNumber },
      'Using rule-based classification fallback');

    // Early turns: establish rapport
    if (turnNumber <= 2) {
      return {
        intent: 'PROBE',
        confidence: 0.8,
        rationale: 'Early turn: establish rapport and show interest',
      };
    }

    // Check for silence or repair triggers
    if (!lastScammerMessage || lastScammerMessage.trim().length < 3) {
      return {
        intent: 'REPAIR',
        confidence: 0.9,
        rationale: 'Empty or minimal scammer message requires repair',
      };
    }

    // Late turns: close if near max
    if (turnNumber >= 8) {
      return {
        intent: 'CLOSE',
        confidence: 0.85,
        rationale: 'Approaching maximum turns, natural exit',
      };
    }

    // Mid-game: lure infrastructure based on scenario
    const hasInfrastructureKeywords = this.detectInfrastructureKeywords(lastScammerMessage, scenario);
    if (hasInfrastructureKeywords) {
      return {
        intent: 'REPEAT_FOR_DETAIL',
        confidence: 0.75,
        rationale: 'Scammer mentioned infrastructure identifiers, request repeat for clarity',
      };
    }

    // Persona-based decisions
    const trustLevel = persona.trustLevel as string;
    const disclosurePattern = persona.disclosurePattern as any;

    // High-trust personas disclose after configured turns
    if (trustLevel === 'HIGH' || trustLevel === 'VERY_HIGH') {
      const afterTurns = disclosurePattern?.afterTurns || 4;
      if (turnNumber >= afterTurns && turnNumber % 3 === 0) {
        return {
          intent: 'DISCLOSE_CREDENTIAL',
          confidence: 0.7,
          rationale: 'High-trust persona at appropriate turn for disclosure',
        };
      }
    }

    // Default mid-game: alternate between lure and stall
    if (turnNumber % 2 === 0) {
      return {
        intent: 'LURE_INFRASTRUCTURE',
        confidence: 0.65,
        rationale: 'Mid-game: actively lure infrastructure details',
      };
    } else {
      return {
        intent: 'STALL',
        confidence: 0.6,
        rationale: 'Mid-game: hesitate to encourage scammer elaboration',
      };
    }
  }

  /**
   * Detect infrastructure-related keywords in the scammer's message.
   */
  private detectInfrastructureKeywords(message: string, _scenario: string): boolean {
    const lowerMessage = message.toLowerCase();

    const infrastructurePatterns = [
      // Financial
      /account.*number/i,
      /wallet.*address/i,
      /routing.*number/i,
      /sort.*code/i,
      /swift.*code/i,
      /iban/i,

      // References
      /reference.*number/i,
      /case.*number/i,
      /transaction.*id/i,
      /confirmation.*code/i,

      // Contact
      /call.*back/i,
      /phone.*number/i,
      /whatsapp/i,
      /telegram/i,
      /email.*address/i,

      // Crypto
      /bitcoin/i,
      /ethereum/i,
      /crypto/i,
      /wallet/i,
    ];

    return infrastructurePatterns.some(pattern => pattern.test(lowerMessage));
  }

  /**
   * Format conversation history for TypeSafe context.
   */
  private formatHistory(history: Array<{ sender: string; content: string }>): string {
    return history
      .map(msg => `${msg.sender}: ${msg.content}`)
      .join('\n');
  }

  /**
   * Describe persona characteristics for classification context.
   */
  private describePersona(persona: VictimPersona): string {
    return `${persona.age}yo ${persona.occupation}, trust level: ${persona.trustLevel}, tech literacy: ${persona.techLiteracy}`;
  }
}

export const responseClassifierService = new ResponseClassifierService();
