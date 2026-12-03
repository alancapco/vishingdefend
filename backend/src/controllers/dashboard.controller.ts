import type { FastifyRequest, FastifyReply } from 'fastify';
import { dashboardService } from '@/services/dashboard/dashboard.service.js';

export async function getDashboardController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const metrics = await dashboardService.getDashboardMetrics();

  return reply.send({
    success: true,
    data: metrics,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
      fixtureData: true,
      note: 'Dashboard metrics include fixture data for demonstration purposes',
    },
  });
}
