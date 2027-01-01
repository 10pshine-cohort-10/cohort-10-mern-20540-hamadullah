import { closeServer, createApp, finishesWithin, listen } from './app';
import { sequelize } from './config/database';
import { config } from './config/env';
import { logger } from './config/logger';

/** How long closing the server and the database may take after Ctrl+C or SIGTERM. */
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
    const stop = async (): Promise<void> => {
      await closeServer(server);
      await sequelize.close();
    };
    try {
      if (await finishesWithin(stop(), SHUTDOWN_TIMEOUT_MS)) {
        process.exit(0);
      }
      logger.error({ timeoutMs: SHUTDOWN_TIMEOUT_MS }, 'Shutdown did not finish in time');
      process.exit(1);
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
    if (!(await finishesWithin(sequelize.close(), SHUTDOWN_TIMEOUT_MS))) {
      logger.error(
        { timeoutMs: SHUTDOWN_TIMEOUT_MS },
        'Closing the database did not finish in time',
      );
    }
  } catch (closeError) {
    logger.error({ err: closeError }, 'Could not close the database connection');
  }
  process.exit(1);
});
