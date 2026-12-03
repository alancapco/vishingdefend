import { prisma } from '@/lib/prisma.js';
import { BaseRepository } from './base.repository.js';
import type { Persona } from '@prisma/client';

export class PersonaRepository extends BaseRepository<Persona> {
  constructor() {
    super(prisma.persona);
  }

  async findActive() {
    return prisma.persona.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  async findByName(name: string) {
    return prisma.persona.findUnique({
      where: { name },
    });
  }

  async findByLanguage(language: string) {
    return prisma.persona.findMany({
      where: {
        isActive: true,
        language,
      },
      orderBy: { name: 'asc' },
    });
  }
}

export const personaRepository = new PersonaRepository();
