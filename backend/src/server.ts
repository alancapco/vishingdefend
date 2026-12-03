import { createApp } from './app.js';
import { env } from '@/config/env.js';
import { logger } from '@/config/logger.js';
import { prisma } from '@/lib/prisma.js';
import { logLlmRuntimeConfig } from '@/lib/llm/llm-client.js';

async function start() {
  const app = createApp();

  try {
    // Test database connection
    await prisma.$connect();
    logger.info('✅ Database connected');

    // Start server
    await app.listen({
      port: env.PORT,
      host: env.HOST,
    });

    logger.info(`🚀 Server listening on http://${env.HOST}:${env.PORT}`);
    logger.info(`📊 Environment: ${env.NODE_ENV}`);
    logLlmRuntimeConfig();
  } catch (error) {
    logger.error(error, 'Failed to start server');
    process.exit(1);
  }
}

// Graceful shutdown
const gracefulShutdown = async (signal: string) => {
  logger.info(`Received ${signal}, starting graceful shutdown`);

  try {
    await prisma.$disconnect();
    logger.info('Database disconnected');

    process.exit(0);
  } catch (error) {
    logger.error(error, 'Error during shutdown');
    process.exit(1);
  }
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

start();
