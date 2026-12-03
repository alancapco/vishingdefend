import type { FastifyRequest, FastifyReply } from 'fastify';
import { caseService } from '@/services/case/case.service.js';
import { CreateCaseSchema, UpdateCaseStatusSchema } from '@/types/api.types.js';

export async function createCaseController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const data = CreateCaseSchema.parse(request.body);
  const userId = (request.user as any)?.id || 'system'; // TODO: proper auth

  const newCase = await caseService.createCase(data, userId);

  return reply.status(201).send({
    success: true,
    data: newCase,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}

export async function getCaseController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { id } = request.params;
  const caseData = await caseService.getCaseById(id);

  return reply.send({
    success: true,
    data: caseData,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}

export async function listCasesController(
  request: FastifyRequest<{
    Querystring: {
      status?: string;
      targetBank?: string;
      limit?: string;
    };
  }>,
  reply: FastifyReply
) {
  const { status, targetBank, limit } = request.query;

  const cases = await caseService.getCases({
    status,
    targetBank,
    limit: limit ? parseInt(limit) : undefined,
  });

  return reply.send({
    success: true,
    data: cases,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}

export async function updateCaseStatusController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { id } = request.params;
  const data = UpdateCaseStatusSchema.parse(request.body);
  const userId = (request.user as any)?.id || 'system'; // TODO: proper auth

  const updatedCase = await caseService.updateCaseStatus(id, data, userId);

  return reply.send({
    success: true,
    data: updatedCase,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}

export async function getCaseArtefactsController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { id } = request.params;
  const artefacts = await caseService.getCaseArtefacts(id);

  return reply.send({
    success: true,
    data: artefacts,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}
