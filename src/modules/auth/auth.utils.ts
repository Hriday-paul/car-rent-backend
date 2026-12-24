import jwt, { JwtPayload } from 'jsonwebtoken';
import httpStatus from 'http-status';
import { Request } from 'express';
import { Role } from '../../../generated/prisma/enums';
import config from '../../config';
import AppError from '../../error/AppError';

const ACCESS_TOKEN_TTL = 60 * 30; // 30 minutes
const REFRESH_TOKEN_TTL = 60 * 60 * 24 * 7; // 7 days

type TTokenPayload = { userId: string; role: Role };

export const createAccessToken = (payload: TTokenPayload) =>
  jwt.sign(payload, config.jwt_access_secret, { expiresIn: ACCESS_TOKEN_TTL });

export const createRefreshToken = (payload: TTokenPayload) =>
  jwt.sign(payload, config.jwt_refresh_secret, { expiresIn: REFRESH_TOKEN_TTL });

export const verifyToken = (token: string, secret: string) => {
  try {
    return jwt.verify(token, secret) as JwtPayload;
  } catch {
    throw new AppError(httpStatus.UNAUTHORIZED, 'Session has expired. Please try again');
  }
};

/**
 * The short-lived OTP token. The frontend sends it in the `token` header, because
 * `Authorization` may already hold an access token.
 */
export const getOtpToken = (req: Request) => {
  const token = req.header('token') || req.headers.authorization?.replace(/^Bearer /, '');
  if (!token) {
    throw new AppError(httpStatus.UNAUTHORIZED, 'You are not authorized');
  }
  return token;
};
