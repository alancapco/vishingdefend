import { FastifyRequest, FastifyReply } from 'fastify';
import { SimulationService } from '../services/simulation/simulation.service';
import { voiceService } from '../services/voice/voice.service';
import { z } from 'zod';
import { logger } from '@/config/logger.js';
import { describeLlmError, serializeLlmError } from '@/lib/llm/llm-client.js';

const startSessionSchema = z.object({
  personaId: z.string().uuid(),
  scenarioType: z.enum(['INVESTMENT_OPPORTUNITY', 'TAX_AUTHORITY', 'TECH_SUPPORT', 'URGENT_TRANSFER']),
});

const respondSchema = z.object({
  sessionId: z.string().uuid(),
  message: z.string().min(1).max(8000),
});

export class SimulationController {
  private service: SimulationService;

  constructor() {
    this.service = new SimulationService();
  }

  /**
   * POST /api/simulation/start
   * Start a new simulation session
   */
  async startSession(req: FastifyRequest, reply: FastifyReply) {
    try {
      const { personaId, scenarioType } = startSessionSchema.parse(req.body);

      const session = await this.service.startSession(personaId, scenarioType);

      return reply.code(200).send({
        success: true,
        data: session,
      });
    } catch (error: any) {
      return reply.code(400).send({
        success: false,
        error: {
          code: 'SIMULATION_START_FAILED',
          message: error.message,
        },
      });
    }
  }

  /**
   * POST /api/simulation/respond
   * Submit scammer message and get victim response
   */
  async respond(req: FastifyRequest, reply: FastifyReply) {
    const rawBody = req.body as { sessionId?: string; message?: string } | undefined;
    logger.info({
      sessionId: rawBody?.sessionId,
      messageChars: rawBody?.message?.length ?? 0,
      bodyType: typeof req.body,
    }, 'Simulation respond received');

    try {
      const { sessionId, message } = respondSchema.parse(req.body);

      const result = await this.service.processScammerMessage(sessionId, message);

      logger.info({
        sessionId,
        turnNumber: result.turnNumber,
        isComplete: result.isComplete,
        extractionCount: result.extractions.length,
      }, 'Simulation respond succeeded');

      return reply.code(200).send({
        success: true,
        data: result,
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        logger.error({
          sessionId: rawBody?.sessionId,
          messageChars: rawBody?.message?.length ?? 0,
          issues: error.errors,
        }, 'Simulation respond validation failed');

        return reply.code(400).send({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: error.errors.map((issue) => issue.message).join('; '),
            details: error.errors,
          },
        });
      }

      const llmMessage = describeLlmError(error);
      const llmStatus = typeof error?.status === 'number' ? error.status : 400;

      logger.error({
        sessionId: rawBody?.sessionId,
        messageChars: rawBody?.message?.length ?? 0,
        status: llmStatus,
        ...serializeLlmError(error),
      }, 'Simulation respond failed');

      return reply.code(llmStatus >= 400 && llmStatus < 600 ? llmStatus : 400).send({
        success: false,
        error: {
          code: 'SIMULATION_RESPOND_FAILED',
          message: llmMessage,
        },
      });
    }
  }

  /**
   * GET /api/simulation/:id/debrief
   * Get session debrief data
   */
  async getDebrief(req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    try {
      const debrief = await this.service.getDebrief(req.params.id);

      return reply.code(200).send({
        success: true,
        data: debrief,
      });
    } catch (error: any) {
      return reply.code(404).send({
        success: false,
        error: {
          code: 'SESSION_NOT_FOUND',
          message: error.message,
        },
      });
    }
  }

  /**
   * GET /api/simulation/:id/extractions
   * Get extractions for a session
   */
  async getExtractions(req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    try {
      const extractions = await this.service.getExtractions(req.params.id);

      return reply.code(200).send({
        success: true,
        data: extractions,
      });
    } catch (error: any) {
      return reply.code(404).send({
        success: false,
        error: {
          code: 'SESSION_NOT_FOUND',
          message: error.message,
        },
      });
    }
  }

  /**
   * POST /api/simulation/:id/complete
   * Complete a simulation session and create a case if artefacts were extracted
   */
  async completeSession(req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    try {
      const result = await this.service.completeSession(req.params.id);

      return reply.code(200).send({
        success: true,
        data: result,
      });
    } catch (error: any) {
      return reply.code(400).send({
        success: false,
        error: {
          code: 'SESSION_COMPLETE_FAILED',
          message: error.message,
        },
      });
    }
  }

  /**
   * GET /api/simulation/personas
   * List available victim personas
   */
  async listPersonas(_req: FastifyRequest, reply: FastifyReply) {
    try {
      const { PrismaClient } = await import('@prisma/client');
      const prisma = new PrismaClient();

      const personas = await prisma.victimPersona.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
      });

      await prisma.$disconnect();

      return reply.code(200).send({
        success: true,
        data: personas,
      });
    } catch (error: any) {
      return reply.code(500).send({
        success: false,
        error: {
          code: 'PERSONAS_FETCH_FAILED',
          message: error.message,
        },
      });
    }
  }

  /**
   * POST /api/simulation/voice/stt
   * Convert speech to text using ElevenLabs
   */
  async speechToText(req: FastifyRequest, reply: FastifyReply) {
    try {
      const data = await req.file();

      if (!data) {
        return reply.code(400).send({
          success: false,
          error: {
            code: 'NO_AUDIO_FILE',
            message: 'No audio file provided',
          },
        });
      }

      const audioBuffer = await data.toBuffer();
      const text = await voiceService.speechToText(audioBuffer);

      return reply.code(200).send({
        success: true,
        data: { text },
      });
    } catch (error: any) {
      logger.error({ error: error.message }, 'Speech-to-text failed');
      return reply.code(500).send({
        success: false,
        error: {
          code: 'STT_FAILED',
          message: error.message,
        },
      });
    }
  }

  /**
   * POST /api/simulation/:sessionId/voice/respond
   * Process scammer voice message and return victim response with audio
   */
  async respondWithVoice(req: FastifyRequest<{ Params: { sessionId: string } }>, reply: FastifyReply) {
    try {
      const { sessionId } = req.params;
      const data = await req.file();

      if (!data) {
        return reply.code(400).send({
          success: false,
          error: {
            code: 'NO_AUDIO_FILE',
            message: 'No audio file provided',
          },
        });
      }

      // Convert speech to text
      const audioBuffer = await data.toBuffer();
      const scammerMessage = await voiceService.speechToText(audioBuffer);

      logger.info({ sessionId, transcribedMessage: scammerMessage }, 'Voice message transcribed');

      // Process the message
      const result = await this.service.processScammerMessage(sessionId, scammerMessage);

      // Get session to find persona
      const { PrismaClient } = await import('@prisma/client');
      const prisma = new PrismaClient();
      const session = await prisma.simulationSession.findUnique({
        where: { id: sessionId },
        include: { persona: true },
      });
      await prisma.$disconnect();

      if (!session) {
        throw new Error('Session not found');
      }

      // Generate voice response
      const voiceBuffer = await voiceService.generateVoiceResponse(
        result.victimMessage.content,
        session.persona
      );

      logger.info({
        sessionId,
        turnNumber: result.turnNumber,
        isComplete: result.isComplete,
        audioSize: voiceBuffer.length,
      }, 'Voice response generated');

      return reply.code(200).send({
        success: true,
        data: {
          ...result,
          scammerMessage: scammerMessage, // Include transcribed text
          audio: voiceBuffer.toString('base64'),
          voiceId: voiceService.selectVoiceForPersona(session.persona),
        },
      });
    } catch (error: any) {
      logger.error({ sessionId: req.params.sessionId, error: error.message }, 'Voice respond failed');
      return reply.code(500).send({
        success: false,
        error: {
          code: 'VOICE_RESPOND_FAILED',
          message: error.message,
        },
      });
    }
  }

  /**
   * GET /api/simulation/voices
   * Get available voices from ElevenLabs
   */
  async listVoices(_req: FastifyRequest, reply: FastifyReply) {
    try {
      const voices = await voiceService.getVoices();

      return reply.code(200).send({
        success: true,
        data: voices,
      });
    } catch (error: any) {
      logger.error({ error: error.message }, 'List voices failed');
      return reply.code(500).send({
        success: false,
        error: {
          code: 'VOICES_FETCH_FAILED',
          message: error.message,
        },
      });
    }
  }
}
