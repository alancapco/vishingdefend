import { describe, it, expect } from 'vitest';
import { stixGenerator } from '@/lib/stix/stix-generator.js';

describe('STIXGenerator', () => {
  describe('generateBundle', () => {
    it('should generate valid STIX 2.1 bundle', () => {
      const mockArtefacts = [
        {
          id: 'art-1',
          type: 'ACCOUNT',
          value: '123-456789-001',
          confidence: 0.95,
          verificationState: 'VERIFIED',
          extractedAt: new Date().toISOString(),
          case: { caseNumber: 'IMP-2024-001' },
        },
      ];

      const bundle = stixGenerator.generateBundle(mockArtefacts);

      expect(bundle.type).toBe('bundle');
      expect(bundle.id).toMatch(/^bundle--/);
      expect(bundle.objects).toHaveLength(4); // identity + indicator + observed-data + relationship
      expect(bundle.objects[0].type).toBe('identity');
      expect(bundle.objects.some((obj) => obj.type === 'indicator')).toBe(true);
    });

    it('should skip unverified artefacts', () => {
      const mockArtefacts = [
        {
          id: 'art-1',
          type: 'ACCOUNT',
          value: '123-456789-001',
          confidence: 0.95,
          verificationState: 'EXTRACTED',
          extractedAt: new Date().toISOString(),
        },
      ];

      const bundle = stixGenerator.generateBundle(mockArtefacts);

      expect(bundle.objects).toHaveLength(1); // only identity, no indicators
    });
  });

  describe('validateBundle', () => {
    it('should validate a correct bundle', () => {
      const mockArtefacts = [
        {
          id: 'art-1',
          type: 'URL',
          value: 'https://scam.example.com',
          confidence: 0.98,
          verificationState: 'VERIFIED',
          extractedAt: new Date().toISOString(),
          case: { caseNumber: 'IMP-2024-001' },
        },
      ];

      const bundle = stixGenerator.generateBundle(mockArtefacts);
      const validation = stixGenerator.validateBundle(bundle);

      expect(validation.valid).toBe(true);
      expect(validation.errors).toHaveLength(0);
    });

    it('should detect invalid bundle type', () => {
      const invalidBundle = {
        type: 'invalid' as any,
        id: 'bundle--123',
        objects: [],
      };

      const validation = stixGenerator.validateBundle(invalidBundle);

      expect(validation.valid).toBe(false);
      expect(validation.errors.length).toBeGreaterThan(0);
    });
  });

  describe('generatePattern', () => {
    it('should generate correct pattern for account', () => {
      const mockArtefact = {
        type: 'ACCOUNT',
        value: '123-456789-001',
        confidence: 0.95,
        verificationState: 'VERIFIED',
        extractedAt: new Date().toISOString(),
      };

      const bundle = stixGenerator.generateBundle([mockArtefact]);
      const indicator = bundle.objects.find((obj) => obj.type === 'indicator') as any;

      expect(indicator.pattern).toContain('bank-account:account_number');
      expect(indicator.pattern).toContain('123-456789-001');
    });

    it('should generate correct pattern for URL', () => {
      const mockArtefact = {
        type: 'URL',
        value: 'https://scam.example.com',
        confidence: 0.98,
        verificationState: 'VERIFIED',
        extractedAt: new Date().toISOString(),
      };

      const bundle = stixGenerator.generateBundle([mockArtefact]);
      const indicator = bundle.objects.find((obj) => obj.type === 'indicator') as any;

      expect(indicator.pattern).toContain('url:value');
    });
  });
});
