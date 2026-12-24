import { rateLimit } from 'express-rate-limit';
import AppError from '../error/AppError';

/** Each call has its own counter, so create one per route. */
const rateLimiter = (maxPerMinute: number) =>
  rateLimit({
    windowMs: 60 * 1000,
    limit: maxPerMinute,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next) =>
      next(new AppError(429, 'Too many requests. Please try again after a minute')),
  });

export default rateLimiter;
