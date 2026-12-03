import type { TurnConfig } from '@/types/engagement.types.js';

/**
 * Reply Shaping Service
 *
 * Transforms canonical LLM-generated text into more natural spoken output.
 * Applies truncation and disfluency injection without mutating the canonical text.
 */
export class ReplyShapingService {
  /**
   * Truncate long sentences from the end of the text.
   * A sentence is "long" when word count >= minWordsForLongSentence.
   * Removes sentences once maxLongSentences is exceeded.
   */
  truncateLongSentences(text: string, config: TurnConfig): string {
    if (!config.truncateLongSentences) {
      return text;
    }

    // Split into sentences (basic split on . ! ?)
    const sentences = text.split(/(?<=[.!?])\s+/).filter(s => s.trim().length > 0);

    if (sentences.length === 0) {
      return text;
    }

    const result: string[] = [];
    let longSentenceCount = 0;

    for (const sentence of sentences) {
      const wordCount = sentence.split(/\s+/).filter(w => w.length > 0).length;
      const isLong = wordCount >= config.minWordsForLongSentence;

      if (isLong) {
        longSentenceCount++;
        if (longSentenceCount > config.maxLongSentences) {
          // Stop including sentences once we exceed the limit
          break;
        }
      }

      result.push(sentence);
    }

    return result.join(' ').trim();
  }

  /**
   * Inject disfluencies (fillers and false starts) into spoken text.
   * Uses a seeded PRNG for deterministic results per session+turn.
   * Never mutates canonical text - only used for spoken output.
   */
  injectDisfluencies(text: string, config: TurnConfig, language: string, seed: string): string {
    if (!config.injectDisfluencies || config.disfluencyRate <= 0) {
      return text;
    }

    const fillers = this.getFillersForLanguage(language);
    if (fillers.length === 0) {
      return text;
    }

    // Seeded PRNG (mulberry32)
    const rng = this.createSeededRNG(seed);

    // Split by words, preserving punctuation
    const words = text.split(/(\s+)/);
    const result: string[] = [];

    for (let i = 0; i < words.length; i++) {
      const word = words[i];

      // Skip whitespace
      if (/^\s+$/.test(word)) {
        result.push(word);
        continue;
      }

      // Decide whether to inject a filler before this word
      if (rng() < config.disfluencyRate && i > 0) {
        const filler = fillers[Math.floor(rng() * fillers.length)];
        result.push(filler + ' ');
      }

      result.push(word);
    }

    return result.join('');
  }

  /**
   * Get filler words for a specific language.
   */
  private getFillersForLanguage(language: string): string[] {
    const fillerSets: Record<string, string[]> = {
      'en': ['um', 'uh', 'I mean', 'you know', 'like', 'well'],
      'zh-HK': ['呃', '即係', '咁', '嗰個'],
      'zh-CN': ['嗯', '就是', '那个', '呃'],
    };

    return fillerSets[language] || fillerSets['en'];
  }

  /**
   * Create a seeded PRNG using mulberry32 algorithm.
   * Returns a function that generates numbers in [0, 1).
   */
  private createSeededRNG(seed: string): () => number {
    // Convert string seed to numeric seed
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      const char = seed.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }

    let state = Math.abs(hash);

    // mulberry32 implementation
    return function() {
      state = (state + 0x6D2B79F5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
}

export const replyShapingService = new ReplyShapingService();
