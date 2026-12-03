import { describe, it, expect } from 'vitest';
import { emotionPolicyService } from '@/services/simulation/emotion-policy.service.js';
import type { TurnIntent } from '@/types/engagement.types.js';

describe('EmotionPolicyService', () => {
  describe('tagFor', () => {
    it('should return [curious] for PROBE intent', () => {
      const tag = emotionPolicyService.tagFor('PROBE', 'TECH_SUPPORT: Microsoft scam', 'en');
      expect(tag).toBe('[curious]');
    });

    it('should return [hesitant] for STALL intent', () => {
      const tag = emotionPolicyService.tagFor('STALL', 'INVESTMENT_OPPORTUNITY: High returns', 'en');
      expect(tag).toBe('[hesitant]');
    });

    it('should return [confused] for REPEAT_FOR_DETAIL intent', () => {
      const tag = emotionPolicyService.tagFor('REPEAT_FOR_DETAIL', 'TAX_AUTHORITY: Payment demand', 'en');
      expect(tag).toBe('[confused]');
    });

    it('should return [helpful] [quietly curious] for LURE_INFRASTRUCTURE intent', () => {
      const tag = emotionPolicyService.tagFor('LURE_INFRASTRUCTURE', 'TECH_SUPPORT: Virus warning', 'en');
      expect(tag).toBe('[helpful] [quietly curious]');
    });

    it('should return [lower, thoughtful] for DISCLOSE_CREDENTIAL intent', () => {
      const tag = emotionPolicyService.tagFor('DISCLOSE_CREDENTIAL', 'INVESTMENT_OPPORTUNITY: Bitcoin scam', 'en');
      expect(tag).toBe('[lower, thoughtful]');
    });

    it('should return [apologetic] for REPAIR intent', () => {
      const tag = emotionPolicyService.tagFor('REPAIR', 'TAX_AUTHORITY: Tax fraud', 'en');
      expect(tag).toBe('[apologetic]');
    });

    it('should return [warm] for CLOSE intent', () => {
      const tag = emotionPolicyService.tagFor('CLOSE', 'INVESTMENT_OPPORTUNITY: Ponzi scheme', 'en');
      expect(tag).toBe('[warm]');
    });

    it('should return [anxious] for LURE_INFRASTRUCTURE in URGENT_TRANSFER scenario', () => {
      const tag = emotionPolicyService.tagFor('LURE_INFRASTRUCTURE', 'URGENT_TRANSFER: Emergency money request', 'en');
      expect(tag).toBe('[anxious]');
    });

    it('should modulate for TAX_AUTHORITY scenario with PROBE', () => {
      const tag = emotionPolicyService.tagFor('PROBE', 'TAX_AUTHORITY: IRS scam', 'en');
      expect(tag).toBe('[nervous, respectful]');
    });

    it('should modulate for INVESTMENT_OPPORTUNITY scenario with PROBE', () => {
      const tag = emotionPolicyService.tagFor('PROBE', 'INVESTMENT_OPPORTUNITY: Crypto investment', 'en');
      expect(tag).toBe('[curious, excited]');
    });
  });

  describe('renderSpokenText', () => {
    it('should prepend emotion tag to disfluent text', () => {
      const canonical = 'What is your account number?';
      const disfluent = 'Um, what is your account number?';
      const tag = '[curious]';

      const result = emotionPolicyService.renderSpokenText(canonical, disfluent, tag);

      expect(result).toBe('[curious] Um, what is your account number?');
      expect(result).toContain(tag);
      expect(result).toContain(disfluent);
    });

    it('should not prepend neutral tag', () => {
      const canonical = 'I understand.';
      const disfluent = 'I, um, understand.';
      const tag = '[neutral]';

      const result = emotionPolicyService.renderSpokenText(canonical, disfluent, tag);

      expect(result).toBe(disfluent);
      expect(result).not.toContain('[neutral]');
    });

    it('should handle empty emotion tag', () => {
      const canonical = 'Text';
      const disfluent = 'Um, text';
      const tag = '';

      const result = emotionPolicyService.renderSpokenText(canonical, disfluent, tag);

      expect(result).toBe(disfluent);
    });

    it('should handle null emotion tag', () => {
      const canonical = 'Text';
      const disfluent = 'Text';
      const tag = null as any;

      const result = emotionPolicyService.renderSpokenText(canonical, disfluent, tag);

      expect(result).toBe(disfluent);
    });

    it('should only modify spoken text, not canonical text', () => {
      const canonical = 'What is your phone number?';
      const disfluent = 'Um, what is your phone number?';
      const tag = '[helpful]';

      const result = emotionPolicyService.renderSpokenText(canonical, disfluent, tag);

      // Result should contain tag and disfluent text
      expect(result).toContain(tag);
      expect(result).toContain('Um,');

      // Canonical should remain unchanged (this is implicit - we're not mutating it)
      expect(canonical).toBe('What is your phone number?');
    });
  });

  describe('no SSML validation', () => {
    it('should not use SSML tags like <prosody>', () => {
      const intents: TurnIntent[] = ['PROBE', 'STALL', 'REPAIR', 'CLOSE', 'LURE_INFRASTRUCTURE', 'DISCLOSE_CREDENTIAL', 'REPEAT_FOR_DETAIL'];

      for (const intent of intents) {
        const tag = emotionPolicyService.tagFor(intent, 'TECH_SUPPORT: Test', 'en');
        expect(tag).not.toContain('<prosody');
        expect(tag).not.toContain('</prosody');
        expect(tag).not.toContain('<speak');
        expect(tag).not.toContain('</speak');
      }
    });

    it('should use bracket-style audio tags only', () => {
      const intents: TurnIntent[] = ['PROBE', 'STALL', 'REPAIR', 'CLOSE', 'LURE_INFRASTRUCTURE', 'DISCLOSE_CREDENTIAL', 'REPEAT_FOR_DETAIL'];

      for (const intent of intents) {
        const tag = emotionPolicyService.tagFor(intent, 'INVESTMENT_OPPORTUNITY: Test', 'en');

        // Should start with [ and contain ]
        if (tag !== '[neutral]') {
          expect(tag.startsWith('[')).toBe(true);
          expect(tag).toContain(']');
        }
      }
    });
  });

  describe('isValidEmotionTag', () => {
    it('should validate bracket-style tags', () => {
      expect(emotionPolicyService.isValidEmotionTag('[curious]')).toBe(true);
      expect(emotionPolicyService.isValidEmotionTag('[hesitant]')).toBe(true);
      expect(emotionPolicyService.isValidEmotionTag('[helpful] [quietly curious]')).toBe(true);
    });

    it('should reject non-bracket strings', () => {
      expect(emotionPolicyService.isValidEmotionTag('curious')).toBe(false);
      expect(emotionPolicyService.isValidEmotionTag('no brackets')).toBe(false);
    });

    it('should reject SSML-style tags', () => {
      expect(emotionPolicyService.isValidEmotionTag('<prosody rate="slow">')).toBe(false);
      expect(emotionPolicyService.isValidEmotionTag('<speak>')).toBe(false);
    });
  });

  describe('stripEmotionTags', () => {
    it('should remove emotion tags from beginning of text', () => {
      const text = '[curious] What is your account number?';
      const stripped = emotionPolicyService.stripEmotionTags(text);

      expect(stripped).toBe('What is your account number?');
      expect(stripped).not.toContain('[curious]');
    });

    it('should remove multiple emotion tags', () => {
      const text = '[helpful] [quietly curious] Can you tell me more?';
      const stripped = emotionPolicyService.stripEmotionTags(text);

      expect(stripped).toBe('Can you tell me more?');
      expect(stripped).not.toContain('[helpful]');
      expect(stripped).not.toContain('[quietly curious]');
    });

    it('should not remove tags from middle of text', () => {
      const text = 'I am [not] sure about this';
      const stripped = emotionPolicyService.stripEmotionTags(text);

      // Only leading tags are removed
      expect(stripped).toBe('I am [not] sure about this');
    });

    it('should handle text without tags', () => {
      const text = 'Plain text without tags';
      const stripped = emotionPolicyService.stripEmotionTags(text);

      expect(stripped).toBe(text);
    });
  });
});
