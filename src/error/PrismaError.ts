import { Prisma } from '../../generated/prisma/client';
import { TGenericErrorResponse } from '../interface/error';

const build = (statusCode: number, message: string): TGenericErrorResponse => ({
  statusCode,
  message,
  errorSources: [{ path: '', message }],
});

/** Maps known Prisma errors to a safe response, or returns null (handled as a 500). */
const handlePrismaError = (err: unknown): TGenericErrorResponse | null => {
  if (err instanceof Prisma.PrismaClientInitializationError) {
    console.error(err);
    return build(503, 'Service temporarily unavailable');
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002':
        return build(409, 'This record already exists');
      case 'P2003':
        return build(400, 'Related record does not exist');
      case 'P2025':
        return build(404, 'Record not found');
    }
  }
  return null;
};

export default handlePrismaError;
