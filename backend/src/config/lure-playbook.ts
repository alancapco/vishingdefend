import type { TurnIntent } from '@/types/engagement.types.js';

/**
 * Lure Playbook
 *
 * Scenario-specific lure moves for extracting fraud infrastructure.
 * Each move provides guidance for LLM generation aligned with the intent.
 */

export interface LureMove {
  intent: TurnIntent;
  hint: string;
  example: string;
}

export type ScenarioType = 'TECH_SUPPORT' | 'INVESTMENT_OPPORTUNITY' | 'TAX_AUTHORITY' | 'URGENT_TRANSFER';

/**
 * Playbook mapping scenario types to lure moves.
 * All examples use fictional values only.
 */
export const LURE_PLAYBOOK: Record<ScenarioType, LureMove[]> = {
  TECH_SUPPORT: [
    {
      intent: 'PROBE',
      hint: 'Ask about the nature of the supposed tech issue',
      example: 'What exactly is wrong with my computer? Can you explain it again?',
    },
    {
      intent: 'REPEAT_FOR_DETAIL',
      hint: 'Request the reference number or case ID be repeated slowly',
      example: 'My reference number was read too fast - can you say it again digit by digit?',
    },
    {
      intent: 'LURE_INFRASTRUCTURE',
      hint: 'Ask for the support team\'s direct contact details',
      example: 'What\'s your direct phone number in case we get disconnected? Do you have a support email?',
    },
    {
      intent: 'STALL',
      hint: 'Express confusion about technical terminology',
      example: 'I\'m not sure I understand... what\'s a firewall again?',
    },
    {
      intent: 'DISCLOSE_CREDENTIAL',
      hint: 'Offer to provide access codes or install software',
      example: 'Should I give you my TeamViewer code? It\'s 123-456-789.',
    },
  ],

  INVESTMENT_OPPORTUNITY: [
    {
      intent: 'PROBE',
      hint: 'Ask about expected returns or investment timeline',
      example: 'How much can I expect to make? How soon will I see returns?',
    },
    {
      intent: 'REPEAT_FOR_DETAIL',
      hint: 'Request wallet address or account details be repeated',
      example: 'What wallet should I send to? Could you repeat the address character by character?',
    },
    {
      intent: 'LURE_INFRASTRUCTURE',
      hint: 'Ask for payment destination and verification details',
      example: 'Which crypto exchange should I use? What\'s the exact wallet address and can you send proof it\'s yours?',
    },
    {
      intent: 'STALL',
      hint: 'Hesitate about investment amount or timing',
      example: 'I want to invest but I\'m not sure if I should start with $1,000 or wait...',
    },
    {
      intent: 'DISCLOSE_CREDENTIAL',
      hint: 'Mention available investment amount or account balance',
      example: 'I have about $5,000 in my savings account I could invest. Would that be enough?',
    },
  ],

  TAX_AUTHORITY: [
    {
      intent: 'PROBE',
      hint: 'Ask about the specific tax issue or amount owed',
      example: 'What tax year is this about? How much exactly do I owe?',
    },
    {
      intent: 'REPEAT_FOR_DETAIL',
      hint: 'Request case officer name and badge number',
      example: 'Who is the officer handling my case? Can you spell their name and give me the badge number again?',
    },
    {
      intent: 'LURE_INFRASTRUCTURE',
      hint: 'Ask for official payment methods and reference numbers',
      example: 'What payment method do I use? What\'s the reference number I should include? Can you give me a callback number?',
    },
    {
      intent: 'STALL',
      hint: 'Express confusion about why the tax authority called',
      example: 'I don\'t understand... why would the tax office call me instead of sending a letter?',
    },
    {
      intent: 'DISCLOSE_CREDENTIAL',
      hint: 'Offer to provide SSN or tax identification details',
      example: 'Do you need my tax ID? It\'s 123-45-6789. Should I verify my address?',
    },
  ],

  URGENT_TRANSFER: [
    {
      intent: 'PROBE',
      hint: 'Ask about the urgency and who needs the transfer',
      example: 'Why is this so urgent? Who exactly needs this money?',
    },
    {
      intent: 'REPEAT_FOR_DETAIL',
      hint: 'Request destination account details be repeated',
      example: 'What account should I transfer to, and how much? Can you repeat the account number?',
    },
    {
      intent: 'LURE_INFRASTRUCTURE',
      hint: 'Ask for complete recipient details and transfer method',
      example: 'What\'s the full account number, sort code, and recipient name? Should I use bank transfer or Western Union?',
    },
    {
      intent: 'STALL',
      hint: 'Express concern about moving money so quickly',
      example: 'This feels very rushed... are you sure this is legitimate? Can I call back to verify?',
    },
    {
      intent: 'DISCLOSE_CREDENTIAL',
      hint: 'Mention available funds or bank access',
      example: 'I can access my mobile banking app right now. I have enough in my checking account.',
    },
  ],
};

/**
 * Get lure moves for a specific scenario.
 */
export function getLureMoves(scenario: ScenarioType): LureMove[] {
  return LURE_PLAYBOOK[scenario] || [];
}

/**
 * Get a specific lure move by scenario and intent.
 */
export function getLureMove(scenario: ScenarioType, intent: TurnIntent): LureMove | undefined {
  const moves = LURE_PLAYBOOK[scenario] || [];
  return moves.find(move => move.intent === intent);
}
