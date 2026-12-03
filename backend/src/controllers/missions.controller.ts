import type { FastifyRequest, FastifyReply } from 'fastify';
import { missionService } from '@/services/mission/mission.service.js';
import { CreateMissionSchema } from '@/types/api.types.js';

export async function createMissionController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const data = CreateMissionSchema.parse(request.body);
  const userId = (request.user as any)?.id || 'system';

  const mission = await missionService.createMission(data, userId);

  return reply.status(201).send({
    success: true,
    data: mission,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}

export async function getMissionController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { id } = request.params;
  const mission = await missionService.getMissionById(id);

  return reply.send({
    success: true,
    data: mission,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}

export async function listMissionsController(
  request: FastifyRequest<{
    Querystring: {
      state?: string;
      caseId?: string;
      limit?: string;
    };
  }>,
  reply: FastifyReply
) {
  const { state, caseId, limit } = request.query;

  const missions = await missionService.getMissions({
    state,
    caseId,
    limit: limit ? parseInt(limit) : undefined,
  });

  return reply.send({
    success: true,
    data: missions,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}

export async function startMissionController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { id } = request.params;
  const userId = (request.user as any)?.id || 'system';

  const mission = await missionService.startMission(id, userId);

  return reply.send({
    success: true,
    data: mission,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}

export async function haltMissionController(
  request: FastifyRequest<{
    Params: { id: string };
    Body: { reason?: string };
  }>,
  reply: FastifyReply
) {
  const { id } = request.params;
  const { reason } = request.body as any;
  const userId = (request.user as any)?.id || 'system';

  const mission = await missionService.haltMission(id, userId, reason);

  return reply.send({
    success: true,
    data: mission,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}
