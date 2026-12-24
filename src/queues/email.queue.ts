import { Queue } from 'bullmq';
import httpStatus from 'http-status';
import AppError from '../error/AppError';
import { connectionInfo } from '../redis';
import { jobs } from './jobs.name';

export type TEmailJob = {
  to: string;
  subject: string;
  html: string;
};

const ENQUEUE_TIMEOUT_MS = 5000;

export const emailQueue = new Queue<TEmailJob>('email', {
  connection: connectionInfo,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: true,
    removeOnFail: 100,
  },
});

// connection problems are logged by the worker; without a listener they would be logged twice
emailQueue.on('error', () => {});

/**
 * Adds an email to the queue; `workers/email.worker.ts` sends it.
 * While Redis is down BullMQ waits forever, so give up after a few seconds instead of hanging the request.
 */
export const addEmailJob = async (data: TEmailJob) => {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new AppError(httpStatus.SERVICE_UNAVAILABLE, 'Could not send the email. Please try again later')),
      ENQUEUE_TIMEOUT_MS,
    );
  });

  try {
    await Promise.race([emailQueue.add(jobs.email, data), timeout]);
  } finally {
    clearTimeout(timer);
  }
};
