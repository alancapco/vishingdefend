import { prisma } from '@/lib/prisma.js';
import { BaseRepository } from './base.repository.js';
import type { AuditEvent } from '@prisma/client';

export class AuditRepository extends BaseRepository<AuditEvent> {
  constructor() {
    super(prisma.auditEvent);
  }

  async logEvent(data: {
    eventType: string;
    entityType: string;
    entityId: string;
    actorId?: string;
    requestId?: string;
    payload: any;
  }) {
    return prisma.auditEvent.create({
      data: {
        eventType: data.eventType,
        entityType: data.entityType,
        entityId: data.entityId,
        actorId: data.actorId,
        requestId: data.requestId,
        payload: data.payload,
      },
    });
  }

  async findByEntity(entityType: string, entityId: string, limit: number = 50) {
    return prisma.auditEvent.findMany({
      where: {
        entityType,
        entityId,
      },
      include: {
        actor: {
          select: {
            username: true,
            role: true,
          },
        },
      },
      orderBy: { timestamp: 'desc' },
      take: limit,
    });
  }

  async findByEventType(eventType: string, limit: number = 100) {
    return prisma.auditEvent.findMany({
      where: { eventType },
      include: {
        actor: {
          select: {
            username: true,
            role: true,
          },
        },
      },
      orderBy: { timestamp: 'desc' },
      take: limit,
    });
  }

  async findRecent(limit: number = 100) {
    return prisma.auditEvent.findMany({
      include: {
        actor: {
          select: {
            username: true,
            role: true,
          },
        },
      },
      orderBy: { timestamp: 'desc' },
      take: limit,
    });
  }
}

export const auditRepository = new AuditRepository();
