import type { FastifyRequest, FastifyReply } from 'fastify';
import { exportService } from '@/services/export/export.service.js';

export async function createExportController(
  request: FastifyRequest<{
    Body: { caseId: string };
  }>,
  reply: FastifyReply
) {
  const { caseId } = request.body as any;
  const userId = (request.user as any)?.id || 'system';

  const result = await exportService.exportCaseToSTIX(caseId, userId);

  return reply.status(201).send({
    success: true,
    data: {
      bundleId: result.bundle.id,
      exportId: result.exportRecord.id,
      objectCount: result.bundle.objects.length,
      bundle: result.bundle,
    },
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}

export async function listExportsController(
  request: FastifyRequest<{
    Querystring: { limit?: string };
  }>,
  reply: FastifyReply
) {
  const limit = request.query.limit ? parseInt(request.query.limit) : 50;
  const exports = await exportService.listExports(limit);

  return reply.send({
    success: true,
    data: exports,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}

export async function getExportController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { id } = request.params;
  const exportRecord = await exportService.getExportById(id);

  return reply.send({
    success: true,
    data: exportRecord,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}

export async function publishToTAXIIController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { id } = request.params;
  const userId = (request.user as any)?.id || 'system';

  const result = await exportService.publishToTAXII(id, userId);

  return reply.send({
    success: true,
    data: result,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}
