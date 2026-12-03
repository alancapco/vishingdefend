import { prisma } from '@/lib/prisma.js';
import { BaseRepository } from './base.repository.js';
import type { AllowlistTarget, TargetType } from '@prisma/client';

export class AllowlistRepository extends BaseRepository<AllowlistTarget> {
  constructor() {
    super(prisma.allowlistTarget);
  }

  async findActive() {
    return prisma.allowlistTarget.findMany({
      where: { isActive: true },
      orderBy: { targetType: 'asc' },
    });
  }

  async findByType(targetType: TargetType) {
    return prisma.allowlistTarget.findMany({
      where: {
        isActive: true,
        targetType,
      },
    });
  }

  async findByIdentifier(targetType: TargetType, identifier: string) {
    return prisma.allowlistTarget.findUnique({
      where: {
        targetType_identifier: {
          targetType,
          identifier,
        },
      },
    });
  }

  async isAllowlisted(targetType: TargetType, identifier: string): Promise<boolean> {
    const target = await this.findByIdentifier(targetType, identifier);
    return target !== null && target.isActive;
  }
}

export const allowlistRepository = new AllowlistRepository();
