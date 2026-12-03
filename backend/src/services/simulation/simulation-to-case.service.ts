import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';
import { logger } from '@/config/logger.js';

/**
 * Service to convert completed simulation sessions into dashboard cases
 * This creates the closed-loop demo: simulation → intelligence → dashboard
 */
export class SimulationToCaseService {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = new PrismaClient();
  }

  /**
   * Convert a completed simulation session into a Case with Artefacts
   * Returns the created case ID
   */
  async convertSimulationToCase(sessionId: string): Promise<string> {
    const session = await this.prisma.simulationSession.findUnique({
      where: { id: sessionId },
      include: {
        persona: true,
        messages: { orderBy: { turnNumber: 'asc' } },
        extractions: { orderBy: { turnNumber: 'asc' } },
      },
    });

    if (!session) {
      throw new Error('Simulation session not found');
    }

    // Check if already converted
    if (session.caseId) {
      logger.info({ sessionId, caseId: session.caseId }, 'Session already converted to case');
      return session.caseId;
    }

    // Get system user (demo operator) to attribute the case
    const systemUser = await this.getSystemUser();

    // Build conversation transcript
    const transcript = session.messages.map(msg => ({
      turn: msg.turnNumber,
      sender: msg.sender,
      message: msg.content,
      timestamp: msg.sentAt,
    }));

    // Create original artifact (the full conversation)
    const originalArtifact = JSON.stringify({
      sessionNumber: session.sessionNumber,
      scenario: session.scenarioType,
      persona: {
        name: session.persona.name,
        age: session.persona.age,
        occupation: session.persona.occupation,
      },
      transcript,
      extractionCount: session.extractionCount,
      manipulationTactics: session.manipulationTactics,
    }, null, 2);

    // Generate hash
    const originalHash = crypto.createHash('sha256').update(originalArtifact).digest('hex');

    // Determine brand type and target from scenario
    const { brandType, targetBank } = this.inferBrandAndTarget(session.scenarioType);

    // Generate case number
    const caseNumber = await this.generateCaseNumber();

    logger.info({
      sessionId,
      sessionNumber: session.sessionNumber,
      caseNumber,
      extractionCount: session.extractions.length,
    }, 'Creating case from simulation');

    // Create the case
    const newCase = await this.prisma.case.create({
      data: {
        caseNumber,
        sourceType: 'SIMULATION',
        sourceChannel: 'Interactive Simulation',
        submitterRole: 'Simulation System',
        originalArtifact,
        originalHash,
        detectedAt: session.startedAt,
        brandType,
        targetBank,
        status: 'OPEN',
        createdById: systemUser.id,
      },
    });

    // Convert all extractions to artefacts
    for (const extraction of session.extractions) {
      await this.prisma.artefact.create({
        data: {
          caseId: newCase.id,
          type: extraction.type,
          value: extraction.value,
          normalizedValue: extraction.normalizedValue,
          sourceSpan: extraction.sourceSpan as any, // JsonValue type compatibility
          confidence: extraction.confidence,
          extractedBy: 'simulation-system',
          verificationState: 'EXTRACTED',
          firstSeen: extraction.extractedAt,
          lastSeen: extraction.extractedAt,
          occurrenceCount: 1,
        },
      });
    }

    // Link the case back to the simulation session
    await this.prisma.simulationSession.update({
      where: { id: sessionId },
      data: { caseId: newCase.id },
    });

    logger.info({
      sessionId,
      caseId: newCase.id,
      caseNumber,
      artefactsCreated: session.extractions.length,
    }, 'Successfully converted simulation to case');

    return newCase.id;
  }

  /**
   * Infer brand type and target bank from scenario type
   */
  private inferBrandAndTarget(scenarioType: string): { brandType: any; targetBank: string } {
    switch (scenarioType) {
      case 'INVESTMENT_OPPORTUNITY':
        return { brandType: 'WEBSITE', targetBank: 'Generic Investment Platform' };
      case 'TAX_AUTHORITY':
        return { brandType: 'SMS', targetBank: 'Hong Kong Government (Impersonation)' };
      case 'TECH_SUPPORT':
        return { brandType: 'CUSTOMER_SERVICE', targetBank: 'HSBC' };
      case 'URGENT_TRANSFER':
        return { brandType: 'SMS', targetBank: 'Generic Bank' };
      default:
        return { brandType: 'SMS', targetBank: 'Unknown' };
    }
  }

  /**
   * Get or create system user for case attribution
   */
  private async getSystemUser() {
    // Try to find demo operator
    let user = await this.prisma.user.findFirst({
      where: { role: 'DEMO_OPERATOR' },
    });

    if (!user) {
      // Fall back to any analyst
      user = await this.prisma.user.findFirst({
        where: { role: 'ANALYST' },
      });
    }

    if (!user) {
      throw new Error('No user found to attribute case. Please create at least one user.');
    }

    return user;
  }

  /**
   * Generate unique case number
   */
  private async generateCaseNumber(): Promise<string> {
    const count = await this.prisma.case.count();
    const year = new Date().getFullYear();
    return `SIM-CASE-${year}-${String(count + 1).padStart(4, '0')}`;
  }
}
