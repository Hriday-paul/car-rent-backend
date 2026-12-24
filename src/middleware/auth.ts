import httpStatus from 'http-status';
import jwt, { JwtPayload } from 'jsonwebtoken';
import catchAsync from '../utils/catchAsync';
import AppError from '../error/AppError';
import config from '../config';
import prisma from '../shared/prisma';
import { Role } from '../../generated/prisma/enums';

/** Requires a valid access token. Pass roles to restrict the route; no roles = any logged-in user. */
const auth = (...userRoles: Role[]) =>
  catchAsync(async (req, res, next) => {
    const token = req.headers.authorization?.replace(/^Bearer /, '');

    if (!token) {
      throw new AppError(httpStatus.UNAUTHORIZED, 'You are not authorized');
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(token, config.jwt_access_secret) as JwtPayload;
    } catch {
      throw new AppError(httpStatus.UNAUTHORIZED, 'Session has expired. Please login again');
    }

    const account = await prisma.auth.findUnique({ where: { userId: decoded.userId } });

    if (!account || !account.isVerified) {
      throw new AppError(httpStatus.UNAUTHORIZED, 'You are not authorized');
    }
    if (!account.isActive) {
      throw new AppError(httpStatus.FORBIDDEN, 'Your account is blocked');
    }
    if (userRoles.length > 0 && !userRoles.includes(account.role)) {
      throw new AppError(httpStatus.FORBIDDEN, 'You do not have permission to access this resource');
    }

    req.user = { id: account.userId, role: account.role };

    next();
  });

export default auth;
