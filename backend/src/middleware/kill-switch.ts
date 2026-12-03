import type { FastifyRequest, FastifyReply } from 'fastify';
import { AppError } from '@/lib/errors/app-error.js';
import { ERROR_CODES } from '@/lib/errors/error-codes.js';
import { prisma } from '@/lib/prisma.js';

export async function killSwitchGuard(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const config = await prisma.systemConfig.findUnique({
    where: { key: 'kill_switch' },
  });

  if (!config) {
    // Kill switch not configured, allow
    return;
  }

  const value = config.value as any;

  if (value.enabled === true) {
    throw new AppError(
      ERROR_CODES.KILL_SWITCH_ACTIVE,
      'Kill switch is active - all mission operations are blocked',
      403,
      {
        activatedAt: value.activatedAt,
        activatedBy: value.activatedBy,
        reason: value.reason,
      }
    );
  }
}
