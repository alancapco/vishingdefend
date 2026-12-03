import { prisma } from '@/lib/prisma.js';
import { BaseRepository } from './base.repository.js';
import type { Case, CaseStatus } from '@prisma/client';

export class CaseRepository extends BaseRepository<Case> {
  constructor() {
    super(prisma.case);
  }

  async findByCaseNumber(caseNumber: string): Promise<Case | null> {
    return prisma.case.findUnique({
      where: { caseNumber },
      include: {
        createdBy: true,
        missions: true,
        artefacts: true,
      },
    });
  }

  async findByStatus(status: CaseStatus, limit?: number): Promise<Case[]> {
    return prisma.case.findMany({
      where: { status },
      include: {
        createdBy: {
          select: {
            id: true,
            username: true,
            email: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  async findByTargetBank(targetBank: string): Promise<Case[]> {
    return prisma.case.findMany({
      where: { targetBank },
      include: {
        createdBy: {
          select: {
            id: true,
            username: true,
            email: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findRecent(limit: number = 20): Promise<Case[]> {
    return prisma.case.findMany({
      include: {
        createdBy: {
          select: {
            id: true,
            username: true,
            email: true,
            role: true,
          },
        },
        _count: {
          select: {
            missions: true,
            artefacts: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  async checkDuplicateHash(hash: string): Promise<Case | null> {
    return prisma.case.findFirst({
      where: { originalHash: hash },
    });
  }

  async updateStatus(id: string, status: CaseStatus): Promise<Case> {
    return prisma.case.update({
      where: { id },
      data: { status },
    });
  }

  async getCaseWithDetails(id: string) {
    return prisma.case.findUnique({
      where: { id },
      include: {
        createdBy: {
          select: {
            id: true,
            username: true,
            email: true,
            role: true,
          },
        },
        missions: {
          include: {
            persona: true,
            target: true,
            _count: {
              select: { artefacts: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        artefacts: {
          include: {
            adjudications: {
              include: {
                reviewedBy: {
                  select: {
                    id: true,
                    username: true,
                  },
                },
              },
              orderBy: { reviewedAt: 'desc' },
              take: 1,
            },
          },
          orderBy: { extractedAt: 'desc' },
        },
      },
    });
  }
}

export const caseRepository = new CaseRepository();
