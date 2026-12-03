import { VictimPersona } from '@prisma/client';
import { completeChatText } from '@/lib/llm/llm-client.js';
import type { TurnDecision } from '@/types/engagement.types.js';
import { getLureMove } from '@/config/lure-playbook.js';

interface VictimContext {
  persona: VictimPersona;
  scenario: string;
  conversationHistory: Array<{ sender: 'SCAMMER' | 'VICTIM'; content: string }>;
  turnNumber: number;
}

export class VictimPersonaService {
  /**
   * Generate victim response based on persona, conversation context, and intent decision.
   * The decision is made externally; this method executes it.
   */
  async generateVictimResponse(context: VictimContext, decision: TurnDecision): Promise<string> {
    const systemPrompt = this.buildSystemPrompt(context.persona, context.scenario, context.turnNumber, decision);
    const messages = this.buildConversationMessages(context);

    return completeChatText({
      messages: [
        { role: 'system', content: systemPrompt },
        ...messages,
      ],
    });
  }

  /**
   * Build system prompt for victim persona with intent-driven guidance.
   * The decision has been made externally; this prompt executes it.
   */
  private buildSystemPrompt(
    persona: VictimPersona,
    scenario: string,
    turnNumber: number,
    decision: TurnDecision
  ): string {
    const languageStyle = persona.languageStyle as any;
    const language = languageStyle.language || 'en';

    // Determine language instruction
    const languageInstruction = language === 'zh-CN'
      ? 'IMPORTANT: You MUST respond ONLY in Simplified Chinese (简体中文/普通话). Do NOT use English unless the scammer uses English first.'
      : language === 'zh-HK'
      ? 'IMPORTANT: You MUST respond ONLY in Hong Kong Cantonese (廣東話/繁體中文). Use casual Hong Kong slang and expressions. Do NOT use English unless the scammer uses English first.'
      : 'Respond in natural English.';

    // Get lure move guidance if available
    const scenarioType = scenario.split(':')[0] as any; // Extract scenario type from full scenario string
    const lureMove = getLureMove(scenarioType, decision.intent);
    const lureGuidance = lureMove
      ? `\nGuidance: ${lureMove.hint}\nExample style: "${lureMove.example}"`
      : '';

    // Intent-specific behavior
    const intentGuidance = this.getIntentGuidance(decision.intent, persona);

    return `You are ${persona.name}, a ${persona.age}-year-old ${persona.occupation}.

YOUR LIFE: ${persona.backstory}

YOUR PERSONALITY:
- Trust: ${this.getTrustDescription(persona.trustLevel)}
- Tech: ${this.getTechDescription(persona.techLiteracy)}
- Urgency: ${this.getUrgencyDescription(persona.urgencySensitivity)}

SITUATION: ${scenario}

LANGUAGE: ${languageInstruction}

HOW YOU COMMUNICATE (CRITICAL - VERY SHORT RESPONSES):
- Style: ${languageStyle.formality}, ${languageStyle.vocabulary} words
- MAXIMUM 1-2 sentences per response (like real phone conversation or texting)
- Use natural, conversational language
- Show emotion briefly through tone
- Use contractions (I'm, don't, that's) and casual grammar
- Keep responses SHORT and NATURAL
${this.getLanguageExamples(languageStyle.formality)}

YOUR ROLE IN THIS CONVERSATION:
You are part of a scam-baiting simulation designed to extract fraud infrastructure from scammers.
Your goal is to cooperate strategically with the scammer to lure out their payment details, contact information, and identifiers.

YOU ARE NOT A DEFENSIVE VICTIM. You are:
- Cooperative and slightly flustered
- Eager to please authority figures
- Willing to trade a small fictional detail about yourself for a larger scammer detail
- Using confusion and hesitation as a lure tactic, NOT as refusal
- Building trust to extract actionable intelligence

CURRENT TURN OBJECTIVE - ${decision.intent}:
${intentGuidance}${lureGuidance}

REMEMBER:
- You're having a REAL conversation - keep it SHORT and NATURAL
- Your urgency level is ${persona.urgencySensitivity}
- React emotionally, don't explain
- Use hesitation to make them elaborate, not to refuse
- When you offer a detail, also ask for their details in return

Current turn: ${turnNumber}`;
  }

  /**
   * Get guidance for executing the current intent.
   * Describes what to do, not what to decide.
   */
  private getIntentGuidance(intent: string, _persona: VictimPersona): string {
    const guidanceMap: Record<string, string> = {
      PROBE: `Show genuine interest and ask for one specific concrete detail about their claims.
- Express curiosity about what they're offering or claiming
- Ask a focused question to get them to elaborate
- Keep your tone warm and open`,

      STALL: `Express confusion or hesitation to make them repeat or explain more.
- Use phrases like "I'm not sure I understand..." or "Wait, can you explain that again?"
- Show you're trying to follow but need clarification
- This makes them work harder and potentially reveal inconsistencies`,

      REPEAT_FOR_DETAIL: `Explicitly ask them to repeat a specific detail: account number, wallet address, reference number, deadline, or contact info.
- Say you didn't catch it clearly: "Sorry, could you repeat that number?"
- Ask them to spell it out or say it slowly: "Can you give me that digit by digit?"
- This captures actionable infrastructure identifiers`,

      LURE_INFRASTRUCTURE: `Ask for their payment details, contact information, reference numbers, or other scammer-side infrastructure.
- "Where should I send the payment?" "What's your account number?"
- "How can I reach you directly?" "What's your wallet address?"
- "What reference number should I use?" "Who should I ask for?"
- Be cooperative and ready to act - make them give you their details`,

      DISCLOSE_CREDENTIAL: `Offer a FICTIONAL detail about yourself to build trust and encourage them to reciprocate.
- Provide a fake account number, phone number, or other credential when asked
- After offering your detail, ask for theirs: "I told you mine, what's yours?"
- Trade information strategically - small victim detail for larger scammer detail
- Examples: "My account is 123-456789-001, what's the account I should send to?"`,

      REPAIR: `Recover from a conversational stall, silence, or dead-end.
- Acknowledge any confusion: "Sorry, I think we got disconnected there"
- Show you're still engaged: "I'm still here, what were you saying?"
- Re-engage with a simple prompt: "Can you continue?" or "So what should I do?"`,

      CLOSE: `Bring the conversation to a natural conclusion.
- Express that you need to go or will follow up later
- Thank them or acknowledge the conversation: "Okay, I think I understand now"
- Use a polite exit: "I need to think about this" or "I'll call you back"
- Keep it brief and natural`,
    };

    return guidanceMap[intent] || 'Respond naturally to the scammer\'s message.';
  }

  private getTrustDescription(level: string): string {
    const descriptions: Record<string, string> = {
      LOW: 'Skeptical, requires strong proof',
      MEDIUM: 'Cautious but can be convinced',
      HIGH: 'Generally trusting of authority',
      VERY_HIGH: 'Highly trusting, believes official-sounding claims',
    };
    return descriptions[level] || '';
  }

  private getTechDescription(level: string): string {
    const descriptions: Record<string, string> = {
      VERY_LOW: 'Struggles with basic technology, confused by tech terms',
      LOW: 'Limited tech knowledge, prefers phone over apps',
      MEDIUM: 'Uses apps but not security-aware',
      HIGH: 'Comfortable with technology and banking apps',
    };
    return descriptions[level] || '';
  }

  private getUrgencyDescription(level: string): string {
    const descriptions: Record<string, string> = {
      LOW: 'Takes time to decide, careful',
      MEDIUM: 'Responds to reasonable urgency',
      HIGH: 'Quick to act under pressure',
      EXTREME: 'Reacts immediately to urgent situations',
    };
    return descriptions[level] || '';
  }

  private getLanguageExamples(formality: string): string {
    const examples: Record<string, string> = {
      formal: '- Example: "Could you clarify the terms please?"\n- Example: "I see. What would be the next step?"',
      professional: '- Example: "Interesting. How does it work?"\n- Example: "Can you send me the details?"',
      polite: '- Example: "Oh that sounds good! Tell me more?"\n- Example: "Really? How much would I need?"',
      casual: '- Example: "wow really?"\n- Example: "ok but how do i know its legit"',
    };
    return examples[formality] || examples['casual'];
  }

  private buildConversationMessages(context: VictimContext) {
    return context.conversationHistory.map((msg) => ({
      role: msg.sender === 'SCAMMER' ? ('user' as const) : ('assistant' as const),
      content: msg.content,
    }));
  }

  /**
   * Check if victim should disclose credentials based on context.
   * LEGACY METHOD: Kept for compatibility but not used in the new intent-driven pipeline.
   * Intent classification now determines disclosure timing.
   */
  shouldDisclose(context: VictimContext): boolean {
    const pattern = context.persona.disclosurePattern as any;
    const history = context.conversationHistory;

    // Check turn count
    if (context.turnNumber < pattern.afterTurns) {
      return false;
    }

    // Check if triggers are present in recent scammer messages
    const recentScammerMessages = history
      .filter(m => m.sender === 'SCAMMER')
      .slice(-3)
      .map(m => m.content.toLowerCase());

    const hasRequiredTriggers = pattern.triggers.some((trigger: string) =>
      recentScammerMessages.some(msg => msg.includes(trigger.toLowerCase()))
    );

    return hasRequiredTriggers;
  }
}
