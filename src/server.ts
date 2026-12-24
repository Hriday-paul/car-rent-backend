import { Server } from 'http';
import app from '.';
import config from './config';
import { emailQueue } from './queues/email.queue';
import prisma from './shared/prisma';
import { emailWorker } from './workers/email.worker';

const server: Server = app.listen(config.port, () => {
  console.log(`[server]: Server is running at http://localhost:${config.port}`);
});

const shutdown = (exitCode: number) => {
  server.close(async () => {
    // lets the email being sent finish; queued ones stay in Redis for the next start
    await emailWorker.close();
    await emailQueue.close();
    await prisma.$disconnect();
    process.exit(exitCode);
  });
  // do not hang on open keep-alive connections
  setTimeout(() => process.exit(exitCode), 10_000).unref();
};

process.on('SIGTERM', () => shutdown(0));
process.on('SIGINT', () => shutdown(0));

process.on('unhandledRejection', err => {
  console.error('unhandledRejection detected, shutting down ...', err);
  shutdown(1);
});

process.on('uncaughtException', err => {
  console.error('uncaughtException detected, shutting down ...', err);
  process.exit(1);
});
