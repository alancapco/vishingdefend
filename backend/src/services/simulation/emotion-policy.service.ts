import type { TurnIntent } from '@/types/engagement.types.js';

/**
 * Emotion Policy Service
 *
 * Maps intent and context to ElevenLabs v4 emotion audio tags.
 * These tags influence the TTS output's emotional delivery.
 *
 * IMPORTANT: Eleven v4 uses audio tags like [curious], not SSML.
 */
export class EmotionPolicyService {
  /**
   * Get emotion tag for the current turn intent and context.
   * Returns free-form audio tags suitable for Eleven v4 TTS.
   */
  tagFor(intent: TurnIntent, scenario: string, _language: string): string {
    // Base emotion mapping by intent
    const intentEmotionMap: Record<TurnIntent, string> = {
      PROBE: '[curious]',
      STALL: '[hesitant]',
      REPEAT_FOR_DETAIL: '[confused]',
      LURE_INFRASTRUCTURE: '[helpful] [quietly curious]',
      DISCLOSE_CREDENTIAL: '[lower, thoughtful]',
      REPAIR: '[apologetic]',
      CLOSE: '[warm]',
    };

    let emotion = intentEmotionMap[intent] || '[neutral]';

    // Scenario-specific modulation
    const scenarioType = this.extractScenarioType(scenario);

    if (scenarioType === 'URGENT_TRANSFER' && intent === 'LURE_INFRASTRUCTURE') {
      // High-stakes urgency scenarios should sound more anxious
      emotion = '[anxious]';
    } else if (scenarioType === 'TAX_AUTHORITY' && (intent === 'PROBE' || intent === 'STALL')) {
      // Authority scenarios: show nervous respect
      emotion = '[nervous, respectful]';
    } else if (scenarioType === 'INVESTMENT_OPPORTUNITY' && intent === 'PROBE') {
      // Investment scenarios: show excited interest
      emotion = '[curious, excited]';
    }

    return emotion;
  }

  /**
   * Render spoken text with emotion tag prepended.
   * The emotion tag is added to the disfluent text, not the canonical text.
   */
  renderSpokenText(_canonicalText: string, disfluentText: string, emotionTag: string): string {
    if (!emotionTag || emotionTag === '[neutral]') {
      return disfluentText;
    }

    // Prepend emotion tag with a space
    return `${emotionTag} ${disfluentText}`;
  }

  /**
   * Extract scenario type from full scenario string.
   * Example: "TECH_SUPPORT: Microsoft support scam" -> "TECH_SUPPORT"
   */
  private extractScenarioType(scenario: string): string {
    const match = scenario.match(/^([A-Z_]+)/);
    return match ? match[1] : '';
  }

  /**
   * Check if a string contains valid emotion tags.
   * This is for validation purposes only.
   */
  isValidEmotionTag(tag: string): boolean {
    // Eleven v4 tags are freeform text in brackets
    // Basic validation: starts with [ and ends with ]
    return /^\[.+\]/.test(tag.trim());
  }

  /**
   * Strip emotion tags from text (useful for cleanup or testing).
   */
  stripEmotionTags(text: string): string {
    // Remove all [tag] patterns from the beginning of the text
    return text.replace(/^\s*(\[[^\]]+\]\s*)+/, '').trim();
  }
}

export const emotionPolicyService = new EmotionPolicyService();
