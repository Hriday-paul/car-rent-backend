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
