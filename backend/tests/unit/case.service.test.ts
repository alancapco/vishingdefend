import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CaseService } from '@/services/case/case.service.js';
import { caseRepository } from '@/repositories/case.repository.js';
import { auditRepository } from '@/repositories/audit.repository.js';
import { NotFoundError, ConflictError } from '@/lib/errors/app-error.js';

vi.mock('@/repositories/case.repository.js');
vi.mock('@/repositories/audit.repository.js');

describe('CaseService', () => {
  let caseService: CaseService;

  beforeEach(() => {
    caseService = new CaseService();
    vi.clearAllMocks();
  });

  describe('createCase', () => {
    it('should create a new case with valid data', async () => {
      const mockCase = {
        id: 'test-case-id',
        caseNumber: 'IMP-2024-001',
        sourceType: 'URL',
        targetBank: 'HSBC',
      };

      vi.mocked(caseRepository.checkDuplicateHash).mockResolvedValue(null);
      vi.mocked(caseRepository.count).mockResolvedValue(0);
      vi.mocked(caseRepository.create).mockResolvedValue(mockCase as any);
      vi.mocked(auditRepository.logEvent).mockResolvedValue({} as any);

      const result = await caseService.createCase(
        {
          sourceType: 'URL',
          sourceChannel: 'customer-report',
          submitterRole: 'analyst',
          originalArtifact: 'https://scam.example.com',
          detectedAt: new Date().toISOString(),
          brandType: 'WEBSITE',
          targetBank: 'HSBC',
        },
        'user-123'
      );

      expect(result).toEqual(mockCase);
      expect(caseRepository.create).toHaveBeenCalledOnce();
      expect(auditRepository.logEvent).toHaveBeenCalledOnce();
    });

    it('should throw ConflictError for duplicate artifact', async () => {
      const existingCase = {
        id: 'existing-id',
        caseNumber: 'IMP-2024-001',
      };

      vi.mocked(caseRepository.checkDuplicateHash).mockResolvedValue(existingCase as any);

      await expect(
        caseService.createCase(
          {
            sourceType: 'URL',
            sourceChannel: 'customer-report',
            submitterRole: 'analyst',
            originalArtifact: 'https://scam.example.com',
            detectedAt: new Date().toISOString(),
            brandType: 'WEBSITE',
            targetBank: 'HSBC',
          },
          'user-123'
        )
      ).rejects.toThrow(ConflictError);
    });
  });

  describe('getCaseById', () => {
    it('should return case details when found', async () => {
      const mockCase = {
        id: 'test-id',
        caseNumber: 'IMP-2024-001',
      };

      vi.mocked(caseRepository.getCaseWithDetails).mockResolvedValue(mockCase as any);

      const result = await caseService.getCaseById('test-id');

      expect(result).toEqual(mockCase);
    });

    it('should throw NotFoundError when case does not exist', async () => {
      vi.mocked(caseRepository.getCaseWithDetails).mockResolvedValue(null);

      await expect(caseService.getCaseById('nonexistent')).rejects.toThrow(NotFoundError);
    });
  });
});
