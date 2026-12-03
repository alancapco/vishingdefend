import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import websocket from '@fastify/websocket';
import { env } from '@/config/env.js';
import { logger } from '@/config/logger.js';
import { errorHandler } from '@/middleware/error-handler.js';
import { healthController, readyController } from '@/controllers/health.controller.js';
import {
  createCaseController,
  getCaseController,
  listCasesController,
  updateCaseStatusController,
  getCaseArtefactsController,
} from '@/controllers/cases.controller.js';

export function createApp() {
  const app = Fastify({
    logger,
    requestIdHeader: 'x-request-id',
    requestIdLogLabel: 'requestId',
    disableRequestLogging: false,
    trustProxy: true,
  });

  // Register plugins
  app.register(cors, {
    origin: env.CORS_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    exposedHeaders: ['Content-Range', 'X-Content-Range'],
    preflightContinue: false,
    optionsSuccessStatus: 204,
  });

  app.register(jwt, {
    secret: env.JWT_SECRET,
  });

  app.register(multipart, {
    limits: {
      fileSize: 10 * 1024 * 1024, // 10MB max file size
    },
  });

  // WebSocket support for real-time voice
  app.register(websocket);

  // Error handler
  app.setErrorHandler(errorHandler);

  // Health endpoints
  app.get('/health', healthController);
  app.get('/ready', readyController);

  // API routes
  app.register(async (api) => {
    // Root
    api.get('/', async () => {
      return {
        name: 'ThreatDefend API',
        version: '1.0.0',
        status: 'operational',
        endpoints: {
          health: 'GET /health',
          ready: 'GET /ready',
          cases: {
            create: 'POST /api/cases',
            list: 'GET /api/cases',
            get: 'GET /api/cases/:id',
            updateStatus: 'PATCH /api/cases/:id/status',
            artefacts: 'GET /api/cases/:id/artefacts',
          },
        },
      };
    });

    // Case routes
    api.post('/cases', createCaseController);
    api.get('/cases', listCasesController);
    api.get('/cases/:id', getCaseController);
    api.patch('/cases/:id/status', updateCaseStatusController);
    api.get('/cases/:id/artefacts', getCaseArtefactsController);

    // Mission routes
    const { allowlistGuard } = await import('@/middleware/allowlist-guard.js');
    const { killSwitchGuard } = await import('@/middleware/kill-switch.js');
    const {
      createMissionController,
      getMissionController,
      listMissionsController,
      startMissionController,
      haltMissionController,
    } = await import('@/controllers/missions.controller.js');

    api.post('/missions', { preHandler: [allowlistGuard, killSwitchGuard] }, createMissionController);
    api.get('/missions', listMissionsController);
    api.get('/missions/:id', getMissionController);
    api.post('/missions/:id/start', { preHandler: killSwitchGuard }, startMissionController);
    api.post('/missions/:id/halt', haltMissionController);

    // Artefact routes
    const {
      listArtefactsController,
      getArtefactController,
      adjudicateArtefactController,
      getExtractionMetricsController,
    } = await import('@/controllers/artefacts.controller.js');
    const { getAdjudicationAssistanceController } = await import('@/controllers/adjudication-assistance.controller.js');

    api.get('/artefacts', listArtefactsController);
    api.get('/artefacts/:id', getArtefactController);
    api.get('/artefacts/:id/assistance', getAdjudicationAssistanceController);
    api.post('/artefacts/:id/adjudicate', adjudicateArtefactController);
    api.get('/artefacts/metrics/extraction', getExtractionMetricsController);

    // Export routes
    const {
      createExportController,
      listExportsController,
      getExportController,
      publishToTAXIIController,
    } = await import('@/controllers/export.controller.js');

    api.post('/export/stix', createExportController);
    api.get('/export', listExportsController);
    api.get('/export/:id', getExportController);
    api.post('/export/:id/publish', publishToTAXIIController);

    // Dashboard routes
    const { getDashboardController } = await import('@/controllers/dashboard.controller.js');
    api.get('/dashboard', getDashboardController);

    // Simulation routes
    const { SimulationController } = await import('@/controllers/simulation.controller.js');
    const simulationController = new SimulationController();

    api.post('/simulation/start', async (req, reply) => simulationController.startSession(req, reply));
    api.post('/simulation/respond', async (req, reply) => simulationController.respond(req, reply));
    api.get('/simulation/personas', async (req, reply) => simulationController.listPersonas(req, reply));
    api.get('/simulation/:id/debrief', async (req, reply) => simulationController.getDebrief(req, reply));
    api.get('/simulation/:id/extractions', async (req, reply) => simulationController.getExtractions(req, reply));
    api.post('/simulation/:id/complete', async (req, reply) => simulationController.completeSession(req, reply));

    // Voice simulation routes
    api.post('/simulation/voice/stt', async (req, reply) => simulationController.speechToText(req, reply));
    api.post('/simulation/:sessionId/voice/respond', async (req, reply) => simulationController.respondWithVoice(req, reply));
    api.get('/simulation/voices', async (req, reply) => simulationController.listVoices(req, reply));

    // WebSocket real-time voice stream
    const { simulationStreamController } = await import('@/controllers/simulation-stream.controller.js');
    api.get('/simulation/:sessionId/stream', { websocket: true } as any, async (connection: any, req: any) => {
      const { sessionId } = req.params as { sessionId: string };
      await simulationStreamController.handleConnection(connection.socket, req, sessionId);
    });
  }, { prefix: '/api' });

  return app;
}
