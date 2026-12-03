import { prisma } from '@/lib/prisma.js';
import { BaseRepository } from './base.repository.js';
import type { Mission, MissionState } from '@prisma/client';

export class MissionRepository extends BaseRepository<Mission> {
  constructor() {
    super(prisma.mission);
  }

  async findByMissionNumber(missionNumber: string) {
    return prisma.mission.findUnique({
      where: { missionNumber },
      include: {
        case: true,
        persona: true,
        target: true,
        createdBy: {
          select: {
            id: true,
            username: true,
            email: true,
            role: true,
          },
        },
        artefacts: true,
      },
    });
  }

  async findByState(state: MissionState, limit?: number) {
    return prisma.mission.findMany({
      where: { state },
      include: {
        case: true,
        persona: true,
        target: true,
        createdBy: {
          select: {
            id: true,
            username: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  async findByCaseId(caseId: string) {
    return prisma.mission.findMany({
      where: { caseId },
      include: {
        persona: true,
        target: true,
        _count: {
          select: { artefacts: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateState(id: string, state: MissionState, stateHistoryEntry: any) {
    return prisma.mission.update({
      where: { id },
      data: {
        state,
        stateHistory: {
          push: stateHistoryEntry,
        },
      },
    });
  }

  async updateTranscript(id: string, transcript: any) {
    return prisma.mission.update({
      where: { id },
      data: { transcript },
    });
  }

  async getActiveMissions() {
    return prisma.mission.findMany({
      where: {
        state: {
          in: ['ASSIGNED', 'ENGAGING', 'EXTRACTING', 'AWAITING_ADJUDICATION'],
        },
      },
      include: {
        case: {
          select: {
            caseNumber: true,
            targetBank: true,
          },
        },
        persona: {
          select: {
            name: true,
            language: true,
          },
        },
      },
      orderBy: { startedAt: 'desc' },
    });
  }
}

export const missionRepository = new MissionRepository();
