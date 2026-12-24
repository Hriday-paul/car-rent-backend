
import { Secret } from 'jsonwebtoken';
import jwt from 'jsonwebtoken';
import httpStatus from 'http-status';
import { Prisma } from '../../../generated/prisma/client';
import { OtpType, Role } from '../../../generated/prisma/enums';
import config from '../../config';
import AppError from '../../error/AppError';
import prisma from '../../shared/prisma';
import { verifyGoogleIdToken } from '../../utils/firebase';
import { comparePassword, hashPassword } from '../../utils/password';
import { otpServices } from '../otp/otp.service';
import { createAccessToken, createRefreshToken, verifyToken } from './auth.utils';
import { generateOtp } from '../../utils/otpGenerator';
import moment from 'moment';
import bcrypt from 'bcrypt';
import path from 'path';
import fs from 'fs';
import { emailQueue } from '../../queues/email.queue';
import { jobs } from '../../queues/jobs.name';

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

type TUserWithAuth = Prisma.UserGetPayload<{ include: { auth: true; picture: true } }>;

/** Checks that the account may log in, then returns its public data and tokens */
const startSession = async ({ auth, ...userDoc }: TUserWithAuth) => {
  if (!auth) {
    throw new AppError(httpStatus.NOT_FOUND, 'Account does not exist');
  }
  if (!auth.isActive) {
    throw new AppError(httpStatus.FORBIDDEN, 'Your account is blocked');
  }
  if (!auth.isVerified) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Your account is not verified');
  }

  await prisma.auth.update({ where: { id: auth.id }, data: { lastLoginAt: new Date() } });

  const jwtPayload = { userId: userDoc.id, role: auth.role };

  return {
    user: {
      ...userDoc,
      auth: {
        role: auth.role,
        isActive: auth.isActive,
        isVerified: auth.isVerified,
        isSocial: auth.isSocial,
      },
    },
    accessToken: createAccessToken(jwtPayload),
    refreshToken: createRefreshToken(jwtPayload),
  };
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

  //check if the account is social login
  if (user.auth.isSocial) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'This account is connected to Google. Please log in with Google',
    );
  }

  if (!(await comparePassword(payload.password, user.auth.password))) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Please check your credentials and try again');
  }

  return startSession(user);
};

/** Logs in with a Firebase ID token. Creates the account, or connects the one with the same email. */
const socialLogin = async (payload: { idToken: string; role?: Role }) => {
  const decoded = await verifyGoogleIdToken(payload.idToken);
  const googleId = decoded.uid;
  const email = decoded.email?.trim().toLowerCase();
  const role = payload.role ?? Role.CUSTOMER;
  const include = { auth: true, picture: true } as const;

  if (!email || !decoded.email_verified) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Your Google account has no verified email address');
  }

  // Already connected to this Google account
  const connected = await prisma.user.findFirst({ where: { auth: { googleId } }, include });
  if (connected) {
    return startSession(connected);
  }

  const name = (decoded.name as string | undefined)?.trim() || email.split('@')[0];
  const pictureUrl = decoded.picture;

  const existing = await prisma.user.findUnique({ where: { email }, include });

  if (existing?.auth?.googleId) {
    throw new AppError(
      httpStatus.CONFLICT,
      'This email is already connected to a different Google account',
    );
  }

  const socialAuth = { googleId, isSocial: true, isVerified: true };
  // Someone else may have signed up with this email without verifying it: drop what they chose
  const authUpdate = existing?.auth?.isVerified
    ? socialAuth
    : { ...socialAuth, password: null, role };

  const picture =
    pictureUrl && !existing?.picture ? { create: { url: pictureUrl, key: '' } } : undefined;

  const user = await prisma.user.upsert({
    where: { email },
    update: {
      picture,
      auth: { upsert: { update: authUpdate, create: { ...socialAuth, role } } },
    },
    create: { name, email, picture, auth: { create: { ...socialAuth, role } } },
    include,
  });

  return startSession(user);
};

/** Accounts connected to a social login do not use a password */
const assertNotSocial = (auth: { isSocial: boolean } | null) => {
  if (auth?.isSocial) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'This account is connected to Google. Please log in with Google',
    );
  }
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

  assertNotSocial(auth);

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
  const user = await prisma.user.findUnique({ where: { email }, include: { auth: true } });

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'Account does not exist');
  }
  assertNotSocial(user.auth);

  const currentTime = new Date();
  const otp = generateOtp();
  const expiresAt = moment(currentTime).add(10, 'minute').toDate();

  //hash the otp code
  const hashedOtp = await bcrypt.hash(otp, 10);

  //create a new otp request
  const requestedOtp = await prisma.otp.create({
    data: {
      code: hashedOtp,
      expiredAt: expiresAt,
      createdAt: currentTime,
      isVerified: false,
      type: "FORGOT_PASSWORD",
      userId: user?.id
    }
  })

  const jwtPayload = {
    userId: user?.id,
    role: user?.auth?.role,
    requestId: requestedOtp?.id
  };

  const token = jwt.sign(jwtPayload, config.jwt_auth_secret as Secret, {
    expiresIn: '10m',
  });

  const otpEmailPath = path.join(
    process.cwd(),
    'public',
    'view',
    'forgot_pass_mail.html'
  );

  // pass the email sending task to the email queue to be processed by the worker
  await emailQueue.add(jobs.email,
    {
      to: user?.email,
      subject: "Your Car Rental password reset code",
      html: fs
        .readFileSync(otpEmailPath, 'utf8')
        .replace('{{otp}}', otp)
        .replace('{{email}}', user?.email),
    },
  )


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
  socialLogin,
  changePassword,
  forgotPassword,
  resetPassword,
  refreshToken,
};
