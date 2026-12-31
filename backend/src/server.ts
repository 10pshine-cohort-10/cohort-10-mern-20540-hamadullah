import { closeServer, createApp, listen } from './app';
import { sequelize } from './config/database';
import { config } from './config/env';
import { logger } from './config/logger';

/** How long open requests may take to finish after Ctrl+C or SIGTERM. */
const SHUTDOWN_TIMEOUT_MS = 10_000;

async function start(): Promise<void> {
  await sequelize.authenticate();

  const server = await listen(createApp(), config.port);
  logger.info({ port: config.port, env: config.nodeEnv }, 'API listening');

  let stopping = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (stopping) {
      return;
    }
    stopping = true;
    logger.info({ signal }, 'Shutting down');
    try {
      const forced = await closeServer(server, SHUTDOWN_TIMEOUT_MS);
      if (forced) {
        logger.warn({ timeoutMs: SHUTDOWN_TIMEOUT_MS }, 'Cut requests that were still open');
      }
      await sequelize.close();
      process.exit(0);
    } catch (error) {
      logger.error({ err: error }, 'Shutdown failed');
      process.exit(1);
    }
  };
  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

start().catch(async (error: unknown) => {
  logger.fatal({ err: error }, 'Failed to start the server');
  try {
    await sequelize.close();
  } catch (closeError) {
    logger.error({ err: closeError }, 'Could not close the database connection');
  }
  process.exit(1);
});
