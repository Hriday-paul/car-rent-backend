import httpStatus from 'http-status';
import { OtpType } from '../../../generated/prisma/enums';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { otpServices } from '../otp/otp.service';
import { authService } from './auth.service';
import { getOtpToken } from './auth.utils';

const createUser = catchAsync(async (req, res) => {
  const user = await authService.createUser(req.body);
  const otpToken = await otpServices.resendOtp(user?.email);

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'User registered successfully. Please verify your email',
    data: { otpToken },
  });
});

const loginUser = catchAsync(async (req, res) => {
  const result = await authService.loginUser(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Logged in successfully',
    data: result,
  });
});

const socialLogin = catchAsync(async (req, res) => {
  const result = await authService.socialLogin(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Logged in successfully',
    data: result,
  });
});

const changePassword = catchAsync(async (req, res) => {
  await authService.changePassword(req.user.id, req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Password changed successfully',
  });
});

const forgotPassword = catchAsync(async (req, res) => {
  const result = await authService.forgotPassword(req.body.email);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'An OTP sent to your email',
    data: result,
  });
});

const resetPassword = catchAsync(async (req, res) => {
  await authService.resetPassword(getOtpToken(req), req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Password reset successfully',
  });
});

const refreshToken = catchAsync(async (req, res) => {
  const result = await authService.refreshToken(req.body.refreshToken);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Access token retrieved successfully',
    data: result,
  });
});

export const authController = {
  createUser,
  loginUser,
  socialLogin,
  changePassword,
  forgotPassword,
  resetPassword,
  refreshToken,
};
