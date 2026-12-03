import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ResponseClassifierService } from '@/services/simulation/response-classifier.service.js';
import { typeSafeService } from '@/services/adjudication/typesafe.service.js';
import type { TurnState } from '@/types/engagement.types.js';
import type { VictimPersona } from '@prisma/client';

// Mock TypeSafe service
vi.mock('@/services/adjudication/typesafe.service.js', () => ({
  typeSafeService: {
    classify: vi.fn(),
  },
}));

describe('ResponseClassifierService', () => {
  let service: ResponseClassifierService;
  let mockPersona: VictimPersona;
  let mockState: TurnState;

  beforeEach(() => {
    service = new ResponseClassifierService();

    mockPersona = {
      id: 'persona-1',
      name: 'Test User',
      age: 45,
      occupation: 'Teacher',
      backstory: 'A cautious individual',
      photoUrl: null,
      trustLevel: 'MEDIUM',
      techLiteracy: 'MEDIUM',
      urgencySensitivity: 'MEDIUM',
      disclosurePattern: { afterTurns: 4, triggers: ['investment', 'authority'] },
      languageStyle: { language: 'en', formality: 'polite' },
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as VictimPersona;

    mockState = {
      sessionId: 'session-1',
      turnNumber: 3,
      scenario: 'INVESTMENT_OPPORTUNITY: High-return scam',
      history: [
        { sender: 'SCAMMER', content: 'I have a great investment opportunity' },
        { sender: 'VICTIM', content: 'Tell me more' },
      ],
      lastScammerMessage: 'You can earn 50% returns in 30 days',
      latestCommittedTurn: 2,
    };

    vi.clearAllMocks();
  });

  describe('TypeSafe classification', () => {
    it('should successfully classify with TypeSafe and return valid intent', async () => {
      // Mock successful TypeSafe response
      vi.mocked(typeSafeService.classify).mockResolvedValue({
        answer: 'PROBE',
        confidence: 0.85,
        distribution: { PROBE: 0.85, STALL: 0.10, CLOSE: 0.05 },
      });

      const result = await service.classifyTurn(mockState, mockPersona);

      expect(result.intent).toBe('PROBE');
      expect(result.confidence).toBe(0.85);
      expect(result.distribution).toEqual({ PROBE: 0.85, STALL: 0.10, CLOSE: 0.05 });
      expect(typeSafeService.classify).toHaveBeenCalledOnce();
    });

    it('should handle invalid answer from TypeSafe and fallback to rules', async () => {
      // Mock invalid answer
      vi.mocked(typeSafeService.classify).mockResolvedValue({
        answer: 'INVALID_INTENT',
        confidence: 0.9,
      });

      const result = await service.classifyTurn(mockState, mockPersona);

      // Should fallback to rule-based classification
      expect(result.intent).toBeDefined();
      expect(['PROBE', 'STALL', 'LURE_INFRASTRUCTURE', 'REPEAT_FOR_DETAIL']).toContain(result.intent);
      expect(result.rationale).toContain('rule');
    });

    it('should fallback to rules when TypeSafe throws error', async () => {
      // Mock TypeSafe failure
      vi.mocked(typeSafeService.classify).mockRejectedValue(new Error('API key missing'));

      const result = await service.classifyTurn(mockState, mockPersona);

      // Should use rule-based classification
      expect(result.intent).toBeDefined();
      expect(result.confidence).toBeGreaterThan(0);
      expect(result.rationale).toBeDefined();
    });
  });

  describe('Rule-based fallback classification', () => {
    beforeEach(() => {
      // Force fallback by making TypeSafe throw
      vi.mocked(typeSafeService.classify).mockRejectedValue(new Error('Forced fallback'));
    });

    it('should return PROBE for early turns (turn 1-2)', async () => {
      mockState.turnNumber = 1;

      const result = await service.classifyTurn(mockState, mockPersona);

      expect(result.intent).toBe('PROBE');
      expect(result.rationale).toContain('Early turn');
    });

    it('should return REPAIR for empty scammer message', async () => {
      mockState.lastScammerMessage = '';

      const result = await service.classifyTurn(mockState, mockPersona);

      expect(result.intent).toBe('REPAIR');
      expect(result.confidence).toBeGreaterThanOrEqual(0.9);
    });

    it('should return CLOSE for late turns (turn 8+)', async () => {
      mockState.turnNumber = 9;

      const result = await service.classifyTurn(mockState, mockPersona);

      expect(result.intent).toBe('CLOSE');
      expect(result.rationale).toContain('maximum turns');
    });

    it('should return REPEAT_FOR_DETAIL when infrastructure keywords detected', async () => {
      mockState.lastScammerMessage = 'Send payment to account number 1234567890';
      mockState.turnNumber = 4;

      const result = await service.classifyTurn(mockState, mockPersona);

      expect(result.intent).toBe('REPEAT_FOR_DETAIL');
      expect(result.rationale).toContain('infrastructure');
    });

    it('should return DISCLOSE_CREDENTIAL for high-trust persona at appropriate turn', async () => {
      mockPersona.trustLevel = 'HIGH';
      mockState.turnNumber = 6; // After afterTurns (4), and divisible by 3

      const result = await service.classifyTurn(mockState, mockPersona);

      expect(result.intent).toBe('DISCLOSE_CREDENTIAL');
      expect(result.rationale).toContain('disclosure');
    });

    it('should alternate between LURE_INFRASTRUCTURE and STALL for mid-game turns', async () => {
      mockState.turnNumber = 4; // Even turn
      const result1 = await service.classifyTurn(mockState, mockPersona);
      expect(result1.intent).toBe('LURE_INFRASTRUCTURE');

      mockState.turnNumber = 5; // Odd turn
      const result2 = await service.classifyTurn(mockState, mockPersona);
      expect(result2.intent).toBe('STALL');
    });
  });

  describe('Infrastructure keyword detection', () => {
    beforeEach(() => {
      vi.mocked(typeSafeService.classify).mockRejectedValue(new Error('Forced fallback'));
      mockState.turnNumber = 4; // Mid-game
    });

    it('should detect account number keywords', async () => {
      mockState.lastScammerMessage = 'Transfer to account number 123456';
      const result = await service.classifyTurn(mockState, mockPersona);
      expect(result.intent).toBe('REPEAT_FOR_DETAIL');
    });

    it('should detect wallet address keywords', async () => {
      mockState.lastScammerMessage = 'Send Bitcoin to this wallet address';
      const result = await service.classifyTurn(mockState, mockPersona);
      expect(result.intent).toBe('REPEAT_FOR_DETAIL');
    });

    it('should detect phone number keywords', async () => {
      mockState.lastScammerMessage = 'Call me back on this phone number';
      const result = await service.classifyTurn(mockState, mockPersona);
      expect(result.intent).toBe('REPEAT_FOR_DETAIL');
    });

    it('should detect reference number keywords', async () => {
      mockState.lastScammerMessage = 'Your reference number is ABC123';
      const result = await service.classifyTurn(mockState, mockPersona);
      expect(result.intent).toBe('REPEAT_FOR_DETAIL');
    });
  });
});
