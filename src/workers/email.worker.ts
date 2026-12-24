import { Worker } from 'bullmq';
import { TEmailJob } from '../queues/email.queue';
import { connectionInfo } from '../redis';
import { sendEmail } from '../utils/mailSender';

let lastConnectionError = '';

export const emailWorker = new Worker<TEmailJob>(
  'email',
  async job => {
    const { to, subject, html } = job.data;
    await sendEmail(to, subject, html);
  },
  { connection: connectionInfo },
)
  .on('ready', () => {
    lastConnectionError = '';
    console.log('[email worker]: connected to Redis');
  })
  .on('failed', (job, err) => {
    console.error(`[email worker]: attempt ${job?.attemptsMade} failed, to: ${job?.data.to}:`, err.message);
  })
  .on('error', err => {
    // ioredis retries every 2 seconds, so only log when the error changes
    const message = err.message || (err as NodeJS.ErrnoException).code || String(err);
    if (message !== lastConnectionError) {
      lastConnectionError = message;
      console.error('[email worker]: Redis error:', message);
    }
  });
