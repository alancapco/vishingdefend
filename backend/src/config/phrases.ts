/**
 * Canned Phrases Configuration
 *
 * Pre-written phrases for specific pipeline situations.
 * Used when canned responses are more appropriate than LLM generation.
 */

export interface CannedPhrase {
  intent: string;
  text: string;
  language: string;
}

/**
 * Initial greeting phrases (turn 0 or first victim response)
 */
export const INITIAL_GREETINGS: CannedPhrase[] = [
  { intent: 'PROBE', text: 'Hello? Who is this?', language: 'en' },
  { intent: 'PROBE', text: 'Yes, this is [name]. How can I help you?', language: 'en' },
  { intent: 'PROBE', text: '喂？邊位？', language: 'zh-HK' },
  { intent: 'PROBE', text: '你好，我係[name]。', language: 'zh-HK' },
  { intent: 'PROBE', text: '喂？哪位？', language: 'zh-CN' },
  { intent: 'PROBE', text: '你好，我是[name]。', language: 'zh-CN' },
];

/**
 * Time-wasting stall phrases
 */
export const STALL_PHRASES: CannedPhrase[] = [
  { intent: 'STALL', text: 'Um, wait... can you say that again?', language: 'en' },
  { intent: 'STALL', text: 'Sorry, I didn\'t quite catch that.', language: 'en' },
  { intent: 'STALL', text: 'Hold on, I\'m a bit confused...', language: 'en' },
  { intent: 'STALL', text: 'Can you slow down a bit? I\'m trying to follow.', language: 'en' },
  { intent: 'STALL', text: '呃...等等，你可唔可以講慢啲？', language: 'zh-HK' },
  { intent: 'STALL', text: '唔好意思，我聽唔清楚。', language: 'zh-HK' },
  { intent: 'STALL', text: '等陣，我有啲亂...', language: 'zh-HK' },
  { intent: 'STALL', text: '嗯...等一下，你能说慢点吗？', language: 'zh-CN' },
  { intent: 'STALL', text: '不好意思，我没听清楚。', language: 'zh-CN' },
  { intent: 'STALL', text: '等一下，我有点乱...', language: 'zh-CN' },
];

/**
 * Repair phrases for recovering from silence or partial utterances
 */
export const REPAIR_PHRASES: CannedPhrase[] = [
  { intent: 'REPAIR', text: 'Sorry, are you still there?', language: 'en' },
  { intent: 'REPAIR', text: 'Hello? I think we got disconnected.', language: 'en' },
  { intent: 'REPAIR', text: 'I didn\'t catch that, can you repeat?', language: 'en' },
  { intent: 'REPAIR', text: 'Sorry, I missed what you said just now.', language: 'en' },
  { intent: 'REPAIR', text: '喂？你仲喺度嗎？', language: 'zh-HK' },
  { intent: 'REPAIR', text: '唔好意思，我冇聽到你講乜。', language: 'zh-HK' },
  { intent: 'REPAIR', text: '可唔可以再講一次？', language: 'zh-HK' },
  { intent: 'REPAIR', text: '喂？你还在吗？', language: 'zh-CN' },
  { intent: 'REPAIR', text: '不好意思，我没听到你说什么。', language: 'zh-CN' },
  { intent: 'REPAIR', text: '可以再说一次吗？', language: 'zh-CN' },
];

/**
 * Closing phrases for natural exits
 */
export const CLOSE_PHRASES: CannedPhrase[] = [
  { intent: 'CLOSE', text: 'Okay, I need to think about this. I\'ll call you back.', language: 'en' },
  { intent: 'CLOSE', text: 'I understand. Let me get back to you later.', language: 'en' },
  { intent: 'CLOSE', text: 'Thanks for the information. I need to go now.', language: 'en' },
  { intent: 'CLOSE', text: '好啦，我要諗一諗先。遲啲再搵你。', language: 'zh-HK' },
  { intent: 'CLOSE', text: '我明白喇。我遲啲再覆你。', language: 'zh-HK' },
  { intent: 'CLOSE', text: '多謝你嘅資料。我而家要走喇。', language: 'zh-HK' },
  { intent: 'CLOSE', text: '好的，我要想一想。等一下再找你。', language: 'zh-CN' },
  { intent: 'CLOSE', text: '我明白了。我等一下再回复你。', language: 'zh-CN' },
  { intent: 'CLOSE', text: '谢谢你的信息。我现在要走了。', language: 'zh-CN' },
];

/**
 * Get a random canned phrase for a specific intent and language.
 */
export function getCannedPhrase(intent: string, language: string, phraseSet: CannedPhrase[]): string | null {
  const matches = phraseSet.filter(p => p.intent === intent && p.language === language);

  if (matches.length === 0) {
    // Fallback to English if no match for the language
    const englishMatches = phraseSet.filter(p => p.intent === intent && p.language === 'en');
    if (englishMatches.length === 0) {
      return null;
    }
    return englishMatches[Math.floor(Math.random() * englishMatches.length)].text;
  }

  return matches[Math.floor(Math.random() * matches.length)].text;
}

/**
 * Check if canned phrases should be used based on configuration and context.
 */
export function shouldUseCannedPhrase(
  intent: string,
  turnNumber: number,
  cannedPhrasesEnabled: boolean
): boolean {
  if (!cannedPhrasesEnabled) {
    return false;
  }

  // Always use canned phrases for REPAIR
  if (intent === 'REPAIR') {
    return true;
  }

  // Use canned phrases for initial greeting (turn 1)
  if (intent === 'PROBE' && turnNumber === 1) {
    return true;
  }

  // Occasionally use canned STALL phrases (30% chance)
  if (intent === 'STALL' && Math.random() < 0.3) {
    return true;
  }

  // Use canned CLOSE phrases (50% chance)
  if (intent === 'CLOSE' && Math.random() < 0.5) {
    return true;
  }

  return false;
}
