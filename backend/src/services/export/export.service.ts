import { artefactRepository } from '@/repositories/artefact.repository.js';
import { caseRepository } from '@/repositories/case.repository.js';
import { auditRepository } from '@/repositories/audit.repository.js';
import { stixGenerator } from '@/lib/stix/stix-generator.js';
import { NotFoundError, AppError } from '@/lib/errors/app-error.js';
import { ERROR_CODES } from '@/lib/errors/error-codes.js';
import { logger } from '@/config/logger.js';
import { prisma } from '@/lib/prisma.js';
import type { STIXBundle } from '@/lib/stix/stix-generator.js';

export class ExportService {
  async exportCaseToSTIX(caseId: string, userId: string): Promise<{
    bundle: STIXBundle;
    exportRecord: any;
  }> {
    // Get case with verified artefacts
    const caseData = await caseRepository.getCaseWithDetails(caseId);
    if (!caseData) {
      throw new NotFoundError('Case', caseId);
    }

    // Filter for verified artefacts only
    const verifiedArtefacts = caseData.artefacts.filter(
      (a) => a.verificationState === 'VERIFIED'
    );

    if (verifiedArtefacts.length === 0) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'No verified artefacts available for export',
        400
      );
    }

    logger.info({
      caseId,
      caseNumber: caseData.caseNumber,
      artefactCount: verifiedArtefacts.length,
    }, 'Generating STIX bundle');

    // Generate STIX bundle
    const bundle = stixGenerator.generateBundle(verifiedArtefacts, caseData);

    // Validate bundle
    const validation = stixGenerator.validateBundle(bundle);
    if (!validation.valid) {
      logger.error({
        caseId,
        errors: validation.errors,
      }, 'STIX bundle validation failed');

      throw new AppError(
        ERROR_CODES.STIX_VALIDATION_FAILED,
        'Generated STIX bundle failed validation',
        500,
        { errors: validation.errors }
      );
    }

    // Create intelligence objects for each artefact
    const intelligenceObjects = [];
    for (const artefact of verifiedArtefacts) {
      const stixId = bundle.objects.find(
        (obj) => obj.type === 'indicator' && obj.name?.includes(artefact.value)
      )?.id;

      if (stixId) {
        const intelObj = await prisma.intelligenceObject.create({
          data: {
            objectType: 'indicator',
            artefactId: artefact.id,
            stixId,
            stixData: bundle.objects.find((obj) => obj.id === stixId),
          },
        });
        intelligenceObjects.push(intelObj);
      }
    }

    // Create export record
    const exportRecord = await prisma.exportRecord.create({
      data: {
        bundleId: bundle.id,
        bundleData: bundle,
        objectIds: intelligenceObjects.map((o) => o.id),
        exportedBy: userId,
        taxiiStatus: 'pending',
      },
    });

    // Audit log
    await auditRepository.logEvent({
      eventType: 'stix_export_created',
      entityType: 'export',
      entityId: exportRecord.id,
      actorId: userId,
      payload: {
        caseId,
        caseNumber: caseData.caseNumber,
        bundleId: bundle.id,
        artefactCount: verifiedArtefacts.length,
        objectCount: bundle.objects.length,
      },
    });

    logger.info({
      bundleId: bundle.id,
      exportRecordId: exportRecord.id,
      objectCount: bundle.objects.length,
    }, 'STIX export completed successfully');

    return {
      bundle,
      exportRecord,
    };
  }

  async listExports(limit: number = 50) {
    return prisma.exportRecord.findMany({
      take: limit,
      orderBy: { exportedAt: 'desc' },
    });
  }

  async getExportById(id: string) {
    const exportRecord = await prisma.exportRecord.findUnique({
      where: { id },
    });

    if (!exportRecord) {
      throw new NotFoundError('Export', id);
    }

    return exportRecord;
  }

  async publishToTAXII(exportId: string, userId: string): Promise<{
    success: boolean;
    collectionId: string;
    status: string;
  }> {
    const exportRecord = await this.getExportById(exportId);

    // In a real implementation, this would publish to an actual TAXII 2.1 server
    // For the demo, we simulate the publication

    logger.info({
      exportId,
      bundleId: exportRecord.bundleId,
    }, 'Simulating TAXII publication');

    const collectionId = `collection-${Date.now()}`;

    // Update export record
    await prisma.exportRecord.update({
      where: { id: exportId },
      data: {
        taxiiCollectionId: collectionId,
        taxiiStatus: 'published',
      },
    });

    // Audit log
    await auditRepository.logEvent({
      eventType: 'taxii_published',
      entityType: 'export',
      entityId: exportId,
      actorId: userId,
      payload: {
        bundleId: exportRecord.bundleId,
        collectionId,
        status: 'published',
      },
    });

    logger.info({
      exportId,
      collectionId,
    }, 'TAXII publication simulated successfully');

    return {
      success: true,
      collectionId,
      status: 'published',
    };
  }
}

export const exportService = new ExportService();
