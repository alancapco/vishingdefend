import { prisma } from '@/lib/prisma.js';
import { BaseRepository } from './base.repository.js';
import type { Artefact, ArtefactType, VerificationState } from '@prisma/client';

export class ArtefactRepository extends BaseRepository<Artefact> {
  constructor() {
    super(prisma.artefact);
  }

  async findByType(type: ArtefactType, limit?: number) {
    return prisma.artefact.findMany({
      where: { type },
      include: {
        case: {
          select: {
            caseNumber: true,
            targetBank: true,
          },
        },
        mission: {
          select: {
            missionNumber: true,
          },
        },
        adjudications: {
          include: {
            reviewedBy: {
              select: {
                username: true,
              },
            },
          },
          orderBy: { reviewedAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { extractedAt: 'desc' },
      take: limit,
    });
  }

  async findByVerificationState(state: VerificationState, limit?: number) {
    return prisma.artefact.findMany({
      where: { verificationState: state },
      include: {
        case: {
          select: {
            caseNumber: true,
            targetBank: true,
          },
        },
        adjudications: {
          include: {
            reviewedBy: {
              select: {
                username: true,
              },
            },
          },
          orderBy: { reviewedAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { extractedAt: 'desc' },
      take: limit,
    });
  }

  async findPendingAdjudication(limit: number = 50) {
    return prisma.artefact.findMany({
      where: {
        verificationState: 'EXTRACTED',
      },
      include: {
        case: {
          select: {
            caseNumber: true,
            targetBank: true,
            brandType: true,
          },
        },
        mission: {
          select: {
            missionNumber: true,
            persona: {
              select: {
                name: true,
              },
            },
          },
        },
      },
      orderBy: [
        { confidence: 'desc' },
        { extractedAt: 'desc' },
      ],
      take: limit,
    });
  }

  async findByCaseId(caseId: string) {
    return prisma.artefact.findMany({
      where: { caseId },
      include: {
        mission: {
          select: {
            missionNumber: true,
          },
        },
        adjudications: {
          include: {
            reviewedBy: {
              select: {
                username: true,
              },
            },
          },
          orderBy: { reviewedAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { extractedAt: 'desc' },
    });
  }

  async findByMissionId(missionId: string) {
    return prisma.artefact.findMany({
      where: { missionId },
      include: {
        adjudications: {
          include: {
            reviewedBy: {
              select: {
                username: true,
              },
            },
          },
          orderBy: { reviewedAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { extractedAt: 'desc' },
    });
  }

  async updateVerificationState(id: string, state: VerificationState) {
    return prisma.artefact.update({
      where: { id },
      data: { verificationState: state },
    });
  }

  async findDuplicateValue(caseId: string, type: ArtefactType, value: string) {
    return prisma.artefact.findFirst({
      where: {
        caseId,
        type,
        value,
      },
    });
  }

  async getExtractionMetrics() {
    const total = await prisma.artefact.count();
    const verified = await prisma.artefact.count({
      where: { verificationState: 'VERIFIED' },
    });
    const rejected = await prisma.artefact.count({
      where: { verificationState: 'REJECTED' },
    });

    const byType = await prisma.artefact.groupBy({
      by: ['type'],
      _count: true,
    });

    const byState = await prisma.artefact.groupBy({
      by: ['verificationState'],
      _count: true,
    });

    return {
      total,
      verified,
      rejected,
      byType,
      byState,
    };
  }
}

export const artefactRepository = new ArtefactRepository();
