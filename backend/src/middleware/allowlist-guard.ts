import type { FastifyRequest, FastifyReply } from 'fastify';
import { AppError } from '@/lib/errors/app-error.js';
import { ERROR_CODES } from '@/lib/errors/error-codes.js';

export async function allowlistGuard(
  request: FastifyRequest,
  reply: FastifyReply
) {
  // This middleware checks if the target in the request body is allowlisted
  const body = request.body as any;

  if (!body.targetId) {
    // No target to check, continue
    return;
  }

  const { allowlistRepository } = await import('@/repositories/allowlist.repository.js');

  const target = await allowlistRepository.findById(body.targetId);

  if (!target) {
    throw new AppError(
      ERROR_CODES.TARGET_NOT_ALLOWLISTED,
      'Target is not on the allowlist',
      403,
      { targetId: body.targetId }
    );
  }

  if (!target.isActive) {
    throw new AppError(
      ERROR_CODES.TARGET_NOT_ALLOWLISTED,
      'Target is not active on the allowlist',
      403,
      { targetId: body.targetId, targetIdentifier: target.identifier }
    );
  }

  // Target is allowlisted, continue
}
