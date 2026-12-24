import httpStatus from 'http-status';
import { OtpType, Role } from '../../../generated/prisma/enums';
import config from '../../config';
import AppError from '../../error/AppError';
import prisma from '../../shared/prisma';
import { comparePassword, hashPassword } from '../../utils/password';
import { otpServices } from '../otp/otp.service';
import { createAccessToken, createRefreshToken, verifyToken } from './auth.utils';

type TCreateUser = {
  name: string;
  email: string;
  password: string;
  phone?: string;
  role?: Role;
};

// Create (or re-create a never-verified) account
const createUser = async (payload: TCreateUser) => {
  // picked explicitly so extra body fields can never reach the database
  const { name, email, password, role = Role.CUSTOMER } = payload;
  const phone = payload.phone || null;

  const existing = await prisma.user.findUnique({ where: { email }, include: { auth: true } });

  if (existing?.auth?.isVerified) {
    throw new AppError(httpStatus.CONFLICT, 'Account already exists with this email address');
  }

  const hashedPassword = await hashPassword(password);

  const authData = { password: hashedPassword, role, isVerified: false };

  return prisma.user.upsert({
    where: { email },
    update: { name, phone, auth: { upsert: { update: authData, create: authData } } },
    create: { name, email, phone, auth: { create: authData } }
  });
};

// Login
const loginUser = async (payload: { email: string; password: string }) => {
  const user = await prisma.user.findUnique({
    where: { email: payload.email },
    include: { auth: true, picture: true },
  });

  if (!user?.auth) {
    throw new AppError(httpStatus.NOT_FOUND, 'Account does not exist');
  }

  const { auth, ...userDoc } = user;

  if (!(await comparePassword(payload.password, auth.password))) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Please check your credentials and try again');
  }
  if (!auth.isActive) {
    throw new AppError(httpStatus.FORBIDDEN, 'Your account is blocked');
  }
  if (!auth.isVerified) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Your account is not verified');
  }

  await prisma.auth.update({ where: { id: auth.id }, data: { lastLoginAt: new Date() } });

  const jwtPayload = { userId: user.id, role: auth.role };

  return {
    user: {
      ...userDoc,
      auth: { role: auth.role, isActive: auth.isActive, isVerified: auth.isVerified },
    },
    accessToken: createAccessToken(jwtPayload),
    refreshToken: createRefreshToken(jwtPayload),
  };
};

const assertPasswordsMatch = (newPassword: string, confirmPassword: string) => {
  if (newPassword !== confirmPassword) {
    throw new AppError(httpStatus.BAD_REQUEST, 'New password and confirm password do not match');
  }
};

// Change password
const changePassword = async (
  userId: string,
  payload: { oldPassword: string; newPassword: string; confirmPassword: string },
) => {
  assertPasswordsMatch(payload.newPassword, payload.confirmPassword);

  const auth = await prisma.auth.findUniqueOrThrow({ where: { userId } });

  if (!(await comparePassword(payload.oldPassword, auth.password))) {
    throw new AppError(httpStatus.FORBIDDEN, 'Old password does not match');
  }

  await prisma.auth.update({
    where: { userId },
    data: { password: await hashPassword(payload.newPassword), passwordChangedAt: new Date() },
  });
};

// Forgot password: emails an OTP and returns the token needed to verify it
const forgotPassword = async (email: string) => {
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'Account does not exist');
  }

  const token = await otpServices.sendOtp(user, OtpType.FORGOT_PASSWORD);

  return { email, token };
};

// Reset password: needs the token from forgotPassword, after its OTP was verified
const resetPassword = async (
  token: string,
  payload: { newPassword: string; confirmPassword: string },
) => {
  const { requestId, userId } = verifyToken(token, config.jwt_auth_secret);

  assertPasswordsMatch(payload.newPassword, payload.confirmPassword);

  const password = await hashPassword(payload.newPassword);

  await prisma.$transaction(async tx => {
    // deleting the request makes it single-use
    const { count } = await tx.otp.deleteMany({
      where: { id: requestId, userId, type: OtpType.FORGOT_PASSWORD, isVerified: true },
    });
    if (count === 0) {
      throw new AppError(httpStatus.FORBIDDEN, 'OTP is not verified yet');
    }
    await tx.auth.update({
      where: { userId },
      data: { password, passwordChangedAt: new Date() },
    });
  });
};

// Refresh token
const refreshToken = async (token: string) => {
  const { userId } = verifyToken(token, config.jwt_refresh_secret);

  const auth = await prisma.auth.findUnique({ where: { userId } });

  if (!auth || !auth.isVerified) {
    throw new AppError(httpStatus.UNAUTHORIZED, 'You are not authorized');
  }
  if (!auth.isActive) {
    throw new AppError(httpStatus.FORBIDDEN, 'Your account is blocked');
  }

  const jwtPayload = { userId: auth.userId, role: auth.role };

  return {
    accessToken: createAccessToken(jwtPayload),
    refreshToken: createRefreshToken(jwtPayload),
  };
};

export const authService = {
  createUser,
  loginUser,
  changePassword,
  forgotPassword,
  resetPassword,
  refreshToken,
};
