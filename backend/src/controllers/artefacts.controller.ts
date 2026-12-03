import type { FastifyRequest, FastifyReply } from 'fastify';
import { adjudicationService } from '@/services/adjudication/adjudication.service.js';
import { artefactRepository } from '@/repositories/artefact.repository.js';
import { extractionService } from '@/services/extraction/extraction.service.js';
import { AdjudicateArtefactSchema } from '@/types/api.types.js';

export async function listArtefactsController(
  request: FastifyRequest<{
    Querystring: {
      type?: string;
      state?: string;
      caseId?: string;
      missionId?: string;
      limit?: string;
    };
  }>,
  reply: FastifyReply
) {
  const { type, state, caseId, missionId, limit } = request.query;

  let artefacts;

  if (state === 'EXTRACTED') {
    artefacts = await adjudicationService.getPendingArtefacts(
      limit ? parseInt(limit) : 50
    );
  } else if (type) {
    artefacts = await artefactRepository.findByType(
      type as any,
      limit ? parseInt(limit) : undefined
    );
  } else if (state) {
    artefacts = await artefactRepository.findByVerificationState(
      state as any,
      limit ? parseInt(limit) : undefined
    );
  } else if (caseId) {
    artefacts = await artefactRepository.findByCaseId(caseId);
  } else if (missionId) {
    artefacts = await artefactRepository.findByMissionId(missionId);
  } else {
    artefacts = await artefactRepository.findMany({
      take: limit ? parseInt(limit) : 100,
      orderBy: { extractedAt: 'desc' },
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
      },
    });
  }

  return reply.send({
    success: true,
    data: artefacts,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}

export async function getArtefactController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { id } = request.params;
  const artefact = await artefactRepository.findById(id);

  if (!artefact) {
    return reply.status(404).send({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Artefact not found',
      },
      meta: {
        requestId: request.id,
        timestamp: new Date().toISOString(),
      },
    });
  }

  return reply.send({
    success: true,
    data: artefact,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}

export async function adjudicateArtefactController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { id } = request.params;
  const data = AdjudicateArtefactSchema.parse(request.body);
  const userId = (request.user as any)?.id || 'system';

  const result = await adjudicationService.adjudicateArtefact(id, data, userId);

  return reply.send({
    success: true,
    data: result,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}

export async function getExtractionMetricsController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const metrics = await extractionService.calculateExtractionMetrics();

  return reply.send({
    success: true,
    data: metrics,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}
