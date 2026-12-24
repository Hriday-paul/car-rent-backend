import fs from 'fs/promises';
import path from 'path';
import bcrypt from 'bcrypt';
import httpStatus from 'http-status';
import jwt from 'jsonwebtoken';
import { OtpType } from '../../../generated/prisma/enums';
import config from '../../config';
import AppError from '../../error/AppError';
import { addEmailJob } from '../../queues/email.queue';
import prisma from '../../shared/prisma';
import { generateOtp } from '../../utils/otpGenerator';
import { createAccessToken, verifyToken } from '../auth/auth.utils';

const OTP_TTL_MINUTES = 10;

const mailByType = {
  [OtpType.REGISTER]: { subject: 'Your One Time OTP', template: 'otp_mail.html' },
  [OtpType.FORGOT_PASSWORD]: { subject: 'Your reset password OTP', template: 'forgot_pass_mail.html' },
} as const;

/** Creates an OTP, queues its email, and returns the token that identifies this request */
const sendOtp = async (user: { id: string; email: string }, type: OtpType) => {
  const otp = generateOtp();
  const code = await bcrypt.hash(otp, 10);

  const [, request] = await prisma.$transaction([
    // only the latest code of each type stays valid
    prisma.otp.deleteMany({ where: { userId: user.id, type } }),
    prisma.otp.create({
      data: {
        code,
        type,
        userId: user.id,
        expiredAt: new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000),
      },
    }),
  ]);

  const { subject, template } = mailByType[type];
  const html = await fs.readFile(path.join(process.cwd(), 'public', 'view', template), 'utf8');

  await addEmailJob({
    to: user.email,
    subject,
    html: html.replaceAll('{{otp}}', otp).replaceAll('{{email}}', () => user.email),
  });

  return jwt.sign({ userId: user.id, requestId: request.id }, config.jwt_auth_secret, {
    expiresIn: OTP_TTL_MINUTES * 60,
  });
};

const verifyOtp = async (token: string, otp: string) => {
  const { requestId, userId } = verifyToken(token, config.jwt_auth_secret);

  const request = await prisma.otp.findFirst({ where: { id: requestId, userId } });

  if (!request) {
    throw new AppError(httpStatus.NOT_FOUND, 'Request does not exist. Please request a new OTP');
  }
  if (request.isVerified) {
    throw new AppError(httpStatus.BAD_REQUEST, 'OTP already verified');
  }
  if (new Date() > request.expiredAt) {
    throw new AppError(httpStatus.FORBIDDEN, 'OTP has expired. Please request a new one');
  }

  // count the attempt before comparing, so parallel guesses can not bypass the limit
  const { count } = await prisma.otp.updateMany({
    where: { id: request.id, attempts: { lt: request.maxAttempts } },
    data: { attempts: { increment: 1 } },
  });
  if (count === 0) {
    throw new AppError(httpStatus.FORBIDDEN, 'Too many wrong attempts. Please request a new OTP');
  }

  if (!(await bcrypt.compare(otp, request.code))) {
    throw new AppError(httpStatus.BAD_REQUEST, 'OTP did not match');
  }

  const auth = await prisma.$transaction(async tx => {
    await tx.otp.update({
      where: { id: request.id },
      data: { isVerified: true, verifiedAt: new Date() },
    });

    return request.type === OtpType.REGISTER
      ? tx.auth.update({ where: { userId }, data: { isVerified: true } })
      : tx.auth.findUniqueOrThrow({ where: { userId } });
  });

  return { accessToken: createAccessToken({ userId, role: auth.role }) };
};

/** Resends the signup OTP. For a password reset, call forgot-password again. */
const resendOtp = async (email: string) => {
  const user = await prisma.user.findUnique({ where: { email }, include: { auth: true } });

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'Account does not exist');
  }
  if (user.auth?.isVerified) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Account already verified');
  }

  return { token: await sendOtp(user, OtpType.REGISTER) };
};

export const otpServices = { sendOtp, verifyOtp, resendOtp };
