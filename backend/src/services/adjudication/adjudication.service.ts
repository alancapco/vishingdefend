import { artefactRepository } from '@/repositories/artefact.repository.js';
import { auditRepository } from '@/repositories/audit.repository.js';
import { NotFoundError, AppError } from '@/lib/errors/app-error.js';
import { ERROR_CODES } from '@/lib/errors/error-codes.js';
import type { AdjudicateArtefactRequest } from '@/types/api.types.js';
import type { VerificationState, AdjudicationDecision } from '@prisma/client';

export class AdjudicationService {
  async adjudicateArtefact(
    artefactId: string,
    data: AdjudicateArtefactRequest,
    userId: string
  ) {
    const artefact = await artefactRepository.findById(artefactId);
    if (!artefact) {
      throw new NotFoundError('Artefact', artefactId);
    }

    // Check current state
    if (artefact.verificationState === 'REJECTED' || artefact.verificationState === 'WITHDRAWN') {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        `Artefact in state ${artefact.verificationState} cannot be adjudicated`,
        400
      );
    }

    // Create adjudication record
    const { prisma } = await import('@/lib/prisma.js');
    const adjudication = await prisma.adjudication.create({
      data: {
        artefactId,
        decision: data.decision as AdjudicationDecision,
        reason: data.reason,
        originalValue: data.decision === 'EDIT' ? artefact.value : null,
        editedValue: data.editedValue,
        reviewedById: userId,
      },
    });

    // Update artefact based on decision
    let newState: VerificationState;
    let updateData: any = {};

    switch (data.decision) {
      case 'ACCEPT':
        newState = 'VERIFIED';
        updateData = {
          verificationState: newState,
        };
        break;

      case 'EDIT':
        newState = 'VERIFIED';
        if (!data.editedValue) {
          throw new AppError(
            ERROR_CODES.VALIDATION_ERROR,
            'Edited value is required for EDIT decision',
            400
          );
        }
        updateData = {
          value: data.editedValue,
          normalizedValue: this.normalizeValue(data.editedValue, artefact.type),
          verificationState: newState,
        };
        break;

      case 'REJECT':
        newState = 'REJECTED';
        updateData = {
          verificationState: newState,
        };
        break;

      default:
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          `Invalid decision: ${data.decision}`,
          400
        );
    }

    const updatedArtefact = await artefactRepository.update(artefactId, updateData);

    // Audit log
    await auditRepository.logEvent({
      eventType: 'artefact_adjudicated',
      entityType: 'artefact',
      entityId: artefactId,
      actorId: userId,
      payload: {
        decision: data.decision,
        reason: data.reason,
        oldState: artefact.verificationState,
        newState,
        editedValue: data.editedValue,
      },
    });

    return {
      artefact: updatedArtefact,
      adjudication,
    };
  }

  async getPendingArtefacts(limit: number = 50) {
    return artefactRepository.findPendingAdjudication(limit);
  }

  private normalizeValue(value: string, type: string): string {
    // Reuse normalization logic from extraction service
    switch (type.toLowerCase()) {
      case 'account':
        return value.replace(/[-\s]/g, '');
      case 'phone':
        return value.replace(/[\s\-()]/g, '');
      case 'email':
      case 'wallet':
      case 'handle':
        return value.toLowerCase();
      case 'url':
        try {
          return new URL(value).toString();
        } catch {
          return value.toLowerCase();
        }
      default:
        return value;
    }
  }
}

export const adjudicationService = new AdjudicationService();
