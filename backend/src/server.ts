import { createApp } from './app';
import { sequelize } from './config/database';
import { config } from './config/env';

async function start(): Promise<void> {
  await sequelize.authenticate();

  const server = createApp().listen(config.port, () => {
    console.log(`API listening on http://localhost:${config.port} (${config.nodeEnv})`);
  });

  const shutdown = (signal: string): void => {
    console.log(`${signal} received, shutting down`);
    server.close(() => {
      void sequelize.close().finally(() => process.exit(0));
    });
  };
  process.on('SIGINT', () => {
    shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    shutdown('SIGTERM');
  });
}

start().catch((error: unknown) => {
  console.error('Failed to start the server:', error instanceof Error ? error.message : error);
  process.exit(1);
});
