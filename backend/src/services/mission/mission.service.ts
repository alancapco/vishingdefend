import { missionRepository } from '@/repositories/mission.repository.js';
import { personaRepository } from '@/repositories/persona.repository.js';
import { allowlistRepository } from '@/repositories/allowlist.repository.js';
import { auditRepository } from '@/repositories/audit.repository.js';
import { NotFoundError, AppError } from '@/lib/errors/app-error.js';
import { ERROR_CODES } from '@/lib/errors/error-codes.js';
import type { CreateMissionRequest } from '@/types/api.types.js';
import { createActor } from 'xstate';
import { missionMachine } from './mission.machine.js';

export class MissionService {
  async createMission(data: CreateMissionRequest, userId: string) {
    // Validate case exists
    const { caseRepository } = await import('@/repositories/case.repository.js');
    const caseData = await caseRepository.findById(data.caseId);
    if (!caseData) {
      throw new NotFoundError('Case', data.caseId);
    }

    // Validate persona exists
    const persona = await personaRepository.findById(data.personaId);
    if (!persona) {
      throw new NotFoundError('Persona', data.personaId);
    }
    if (!persona.isActive) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Persona is not active',
        400
      );
    }

    // Validate target exists and is allowlisted
    const target = await allowlistRepository.findById(data.targetId);
    if (!target) {
      throw new NotFoundError('Target', data.targetId);
    }
    if (!target.isActive) {
      throw new AppError(
        ERROR_CODES.TARGET_NOT_ALLOWLISTED,
        'Target is not active on allowlist',
        403
      );
    }

    // Check kill switch
    const killSwitch = await this.checkKillSwitch();
    if (killSwitch) {
      throw new AppError(
        ERROR_CODES.KILL_SWITCH_ACTIVE,
        'Kill switch is active - no missions can be started',
        403
      );
    }

    // Generate mission number
    const count = await missionRepository.count();
    const missionNumber = `MSN-${new Date().getFullYear()}-${String(count + 1).padStart(3, '0')}`;

    // Create mission with state machine
    const initialStateHistory = [
      {
        state: 'IDLE',
        timestamp: new Date().toISOString(),
        note: 'Mission created',
      },
    ];

    const mission = await missionRepository.create({
      missionNumber,
      caseId: data.caseId,
      personaId: data.personaId,
      targetId: data.targetId,
      extractionGoal: data.extractionGoal,
      maxTurns: data.maxTurns || 10,
      state: 'IDLE',
      stateHistory: initialStateHistory,
      createdById: userId,
    });

    // Audit log
    await auditRepository.logEvent({
      eventType: 'mission_created',
      entityType: 'mission',
      entityId: mission.id,
      actorId: userId,
      payload: {
        missionNumber: mission.missionNumber,
        caseId: data.caseId,
        extractionGoal: data.extractionGoal,
      },
    });

    return mission;
  }

  async startMission(id: string, userId: string) {
    const mission = await missionRepository.findById(id);
    if (!mission) {
      throw new NotFoundError('Mission', id);
    }

    if (mission.state !== 'IDLE' && mission.state !== 'ASSIGNED') {
      throw new AppError(
        ERROR_CODES.MISSION_STATE_INVALID,
        `Mission cannot be started from state ${mission.state}`,
        400
      );
    }

    // Check kill switch again
    const killSwitch = await this.checkKillSwitch();
    if (killSwitch) {
      throw new AppError(
        ERROR_CODES.KILL_SWITCH_ACTIVE,
        'Kill switch is active',
        403
      );
    }

    // Update state to ASSIGNED
    const stateHistoryEntry = {
      state: 'ASSIGNED',
      timestamp: new Date().toISOString(),
      note: 'Mission started',
      actorId: userId,
    };

    const updatedMission = await missionRepository.updateState(
      id,
      'ASSIGNED',
      stateHistoryEntry
    );

    // Update startedAt
    await missionRepository.update(id, {
      startedAt: new Date(),
    });

    await auditRepository.logEvent({
      eventType: 'mission_started',
      entityType: 'mission',
      entityId: id,
      actorId: userId,
      payload: {
        missionNumber: mission.missionNumber,
      },
    });

    return updatedMission;
  }

  async haltMission(id: string, userId: string, reason?: string) {
    const mission = await missionRepository.findById(id);
    if (!mission) {
      throw new NotFoundError('Mission', id);
    }

    // Can halt from any non-terminal state
    const terminalStates = ['COMPLETED', 'HALTED', 'FAILED'];
    if (terminalStates.includes(mission.state)) {
      throw new AppError(
        ERROR_CODES.MISSION_STATE_INVALID,
        `Mission cannot be halted from terminal state ${mission.state}`,
        400
      );
    }

    const stateHistoryEntry = {
      state: 'HALTED',
      timestamp: new Date().toISOString(),
      note: reason || 'Mission halted by operator',
      actorId: userId,
    };

    const updatedMission = await missionRepository.updateState(
      id,
      'HALTED',
      stateHistoryEntry
    );

    await auditRepository.logEvent({
      eventType: 'mission_halted',
      entityType: 'mission',
      entityId: id,
      actorId: userId,
      payload: {
        missionNumber: mission.missionNumber,
        reason,
        previousState: mission.state,
      },
    });

    return updatedMission;
  }

  async getMissionById(id: string) {
    const mission = await missionRepository.findByMissionNumber(id);
    if (!mission) {
      // Try by UUID
      const missionById = await missionRepository.findById(id);
      if (!missionById) {
        throw new NotFoundError('Mission', id);
      }
      return missionById;
    }
    return mission;
  }

  async getMissions(filters?: {
    state?: string;
    caseId?: string;
    limit?: number;
  }) {
    if (filters?.state) {
      return missionRepository.findByState(filters.state as any, filters.limit);
    }
    if (filters?.caseId) {
      return missionRepository.findByCaseId(filters.caseId);
    }
    return missionRepository.findMany({
      take: filters?.limit || 50,
      orderBy: { createdAt: 'desc' },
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
    });
  }

  private async checkKillSwitch(): Promise<boolean> {
    const { prisma } = await import('@/lib/prisma.js');
    const config = await prisma.systemConfig.findUnique({
      where: { key: 'kill_switch' },
    });

    if (!config) {
      return false;
    }

    const value = config.value as any;
    return value.enabled === true;
  }
}

export const missionService = new MissionService();
