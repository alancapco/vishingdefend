import { caseRepository } from '@/repositories/case.repository.js';
import { auditRepository } from '@/repositories/audit.repository.js';
import { NotFoundError, ConflictError } from '@/lib/errors/app-error.js';
import type { CreateCaseRequest, UpdateCaseStatusRequest } from '@/types/api.types.js';
import { createHash } from 'crypto';

export class CaseService {
  async createCase(data: CreateCaseRequest, userId: string) {
    // Generate hash for duplicate detection
    const originalHash = createHash('sha256')
      .update(data.originalArtifact)
      .digest('hex');

    // Check for duplicates
    const existingCase = await caseRepository.checkDuplicateHash(originalHash);
    if (existingCase) {
      throw new ConflictError(
        `Case already exists with this artifact`,
        { existingCaseNumber: existingCase.caseNumber }
      );
    }

    // Generate case number
    const count = await caseRepository.count();
    const caseNumber = `IMP-${new Date().getFullYear()}-${String(count + 1).padStart(3, '0')}`;

    // Create case
    const newCase = await caseRepository.create({
      caseNumber,
      sourceType: data.sourceType,
      sourceChannel: data.sourceChannel,
      submitterRole: data.submitterRole,
      originalArtifact: data.originalArtifact,
      originalHash,
      detectedAt: new Date(data.detectedAt),
      brandType: data.brandType,
      targetBank: data.targetBank,
      status: 'OPEN',
      createdById: userId,
    });

    // Audit log
    await auditRepository.logEvent({
      eventType: 'case_created',
      entityType: 'case',
      entityId: newCase.id,
      actorId: userId,
      payload: {
        caseNumber: newCase.caseNumber,
        targetBank: newCase.targetBank,
        brandType: newCase.brandType,
      },
    });

    return newCase;
  }

  async getCaseById(id: string) {
    const caseData = await caseRepository.getCaseWithDetails(id);
    if (!caseData) {
      throw new NotFoundError('Case', id);
    }
    return caseData;
  }

  async getCases(filters?: {
    status?: string;
    targetBank?: string;
    limit?: number;
  }) {
    if (filters?.status) {
      return caseRepository.findByStatus(filters.status as any, filters.limit);
    }
    if (filters?.targetBank) {
      return caseRepository.findByTargetBank(filters.targetBank);
    }
    return caseRepository.findRecent(filters?.limit);
  }

  async updateCaseStatus(id: string, data: UpdateCaseStatusRequest, userId: string) {
    const existingCase = await caseRepository.findById(id);
    if (!existingCase) {
      throw new NotFoundError('Case', id);
    }

    const updatedCase = await caseRepository.updateStatus(id, data.status);

    await auditRepository.logEvent({
      eventType: 'case_status_updated',
      entityType: 'case',
      entityId: id,
      actorId: userId,
      payload: {
        oldStatus: existingCase.status,
        newStatus: data.status,
      },
    });

    return updatedCase;
  }

  async getCaseArtefacts(id: string) {
    const caseData = await caseRepository.findById(id);
    if (!caseData) {
      throw new NotFoundError('Case', id);
    }

    const { artefactRepository } = await import('@/repositories/artefact.repository.js');
    return artefactRepository.findByCaseId(id);
  }
}

export const caseService = new CaseService();
