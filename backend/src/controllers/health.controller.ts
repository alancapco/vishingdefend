import type { FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '@/lib/prisma.js';

export async function healthController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  return reply.send({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
}

export async function readyController(
  request: FastifyRequest,
  reply: FastifyReply
) {
  try {
    // Check database connectivity
    await prisma.$queryRaw`SELECT 1`;

    return reply.send({
      status: 'ready',
      timestamp: new Date().toISOString(),
      services: {
        database: 'up',
      },
    });
  } catch (error) {
    return reply.status(503).send({
      status: 'not_ready',
      timestamp: new Date().toISOString(),
      services: {
        database: 'down',
      },
    });
  }
}
