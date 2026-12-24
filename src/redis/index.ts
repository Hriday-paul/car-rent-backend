import config from '../config';

export const connectionInfo = {
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password,
  maxRetriesPerRequest: null, // REQUIRED for BullMQ workers
  retryStrategy(times: number) {
    return Math.min(times * 50, 2000);
  },
};
