import { artefactRepository } from '@/repositories/artefact.repository.js';
import { extractArtefactsWithLLM } from '@/lib/llm/llm-client.js';
import { validateSourceSpan } from './grounding.service.js';
import { auditRepository } from '@/repositories/audit.repository.js';
import { logger } from '@/config/logger.js';
import type { ArtefactType } from '@prisma/client';

export class ExtractionService {
  async extractFromMission(
    missionId: string,
    caseId: string,
    transcript: any[],
    extractionGoal: string,
    userId: string
  ) {
    logger.info({ missionId, extractionGoal }, 'Starting artefact extraction');

    // Use LLM to extract artefacts
    const extractionResult = await extractArtefactsWithLLM(transcript, extractionGoal);

    const createdArtefacts = [];

    for (const extracted of extractionResult.artefacts) {
      // Validate source span against transcript
      const isValid = validateSourceSpan(extracted.sourceSpan, transcript);

      if (!isValid) {
        logger.warn({
          value: extracted.value,
          type: extracted.type,
        }, 'Source span validation failed - skipping artefact');
        continue;
      }

      // Check for duplicates
      const existing = await artefactRepository.findDuplicateValue(
        caseId,
        extracted.type.toUpperCase() as ArtefactType,
        extracted.value
      );

      if (existing) {
        logger.info({
          value: extracted.value,
          existingId: existing.id,
        }, 'Duplicate artefact found - updating occurrence count');

        await artefactRepository.update(existing.id, {
          occurrenceCount: existing.occurrenceCount + 1,
          lastSeen: new Date(),
        });

        continue;
      }

      // Normalize value
      const normalizedValue = this.normalizeArtefactValue(
        extracted.value,
        extracted.type as any
      );

      // Create new artefact
      const artefact = await artefactRepository.create({
        caseId,
        missionId,
        type: extracted.type.toUpperCase() as ArtefactType,
        value: extracted.value,
        normalizedValue,
        sourceSpan: extracted.sourceSpan,
        confidence: extracted.confidence,
        extractedBy: 'model',
        verificationState: 'EXTRACTED',
      });

      createdArtefacts.push(artefact);

      // Audit log
      await auditRepository.logEvent({
        eventType: 'artefact_extracted',
        entityType: 'artefact',
        entityId: artefact.id,
        actorId: userId,
        payload: {
          type: artefact.type,
          value: artefact.value,
          confidence: artefact.confidence,
          missionId,
        },
      });
    }

    logger.info({
      missionId,
      extractedCount: createdArtefacts.length,
    }, 'Artefact extraction completed');

    return createdArtefacts;
  }

  private normalizeArtefactValue(value: string, type: string): string {
    switch (type.toLowerCase()) {
      case 'account':
        // Remove dashes and spaces from account numbers
        return value.replace(/[-\s]/g, '');

      case 'phone':
        // Remove spaces, dashes, parentheses from phone numbers
        return value.replace(/[\s\-()]/g, '');

      case 'email':
        // Lowercase email addresses
        return value.toLowerCase();

      case 'wallet':
        // Lowercase crypto wallet addresses
        return value.toLowerCase();

      case 'url':
        // Normalize URL (lowercase domain)
        try {
          const url = new URL(value);
          return url.toString();
        } catch {
          return value.toLowerCase();
        }

      case 'handle':
        // Lowercase social media handles
        return value.toLowerCase();

      default:
        return value;
    }
  }

  async calculateExtractionMetrics() {
    const metrics = await artefactRepository.getExtractionMetrics();

    // Calculate precision and recall per type
    // Note: In production, this would compare against labeled test data
    // For demo, we return the fixture-based metrics

    return {
      overall: {
        total: metrics.total,
        verified: metrics.verified,
        rejected: metrics.rejected,
        precision: metrics.verified > 0 ? metrics.verified / metrics.total : 0,
      },
      byType: metrics.byType.map((typeMetric: any) => ({
        type: typeMetric.type,
        count: typeMetric._count,
        // In production, calculate against labeled data
        precision: 0.95, // Fixture demo value
        recall: 0.92, // Fixture demo value
        f1Score: 0.93, // Fixture demo value
      })),
      byState: metrics.byState,
    };
  }
}

export const extractionService = new ExtractionService();
