import { ErrorRequestHandler } from 'express';
import { MulterError } from 'multer';
import config from '../config';
import AppError from '../error/AppError';
import handelMulterError from '../error/MulterError';
import handlePrismaError from '../error/PrismaError';
import { TErrorSources } from '../interface/error';
import { removeRequestUploads } from '../utils/localUpload';

const globalErrorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  // a failed request must not leave its uploaded files behind
  void removeRequestUploads(req);

  const isDev = config.NODE_ENV === 'development';

  let statusCode = 500;
  let message = 'Something went wrong!';
  let errorSources: TErrorSources | undefined;

  const prismaError = handlePrismaError(err);

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
  } else if (err instanceof MulterError) {
    ({ statusCode, message, errorSources } = handelMulterError(err));
  } else if (prismaError) {
    ({ statusCode, message, errorSources } = prismaError);
  } else if (err instanceof SyntaxError) {
    statusCode = 400;
    message = 'Invalid JSON';
  } else if (err?.expose && err?.status) {
    // client errors raised by express itself (body too large, bad encoding, ...)
    statusCode = err.status;
    message = err.message;
  }

  if (statusCode >= 500) {
    console.error(err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    errorSources: errorSources ?? [{ path: '', message }],
    // internals are only exposed while developing
    stack: isDev ? err?.stack : undefined,
  });
};

export default globalErrorHandler;
