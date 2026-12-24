import { Router } from 'express';
import auth from '../../middleware/auth';
import rateLimiter from '../../middleware/rateLimiter';
import req_validator from '../../middleware/req_validation';
import { otpControllers } from '../otp/otp.controller';
import { otpResendValidator, otpVerifyValidator } from '../otp/otp.validation';
import { authController } from './auth.controller';
import {
  changePasswordValidator,
  createAccountValidator,
  forgotPasswordValidator,
  loginAccountValidator,
  refreshTokenValidator,
  resetPasswordValidator,
  socialLoginValidator,
} from './auth.validator';

const router = Router();

// `/signup` is what the frontend calls, `/create` is the original boilerplate path
router.post(
  ['/signup', '/create'],
  rateLimiter(5),
  createAccountValidator,
  req_validator(),
  authController.createUser,
);

router.post(
  '/login',
  rateLimiter(5),
  loginAccountValidator,
  req_validator(),
  authController.loginUser,
);

// Firebase idToken: logs in, or creates the account when it is new
router.post(
  '/login/social',
  rateLimiter(10),
  socialLoginValidator,
  req_validator(),
  authController.socialLogin,
);

router.post('/refresh', refreshTokenValidator, req_validator(), authController.refreshToken);

router.post(
  '/verify-otp',
  rateLimiter(10),
  otpVerifyValidator,
  req_validator(),
  otpControllers.verifyOtp,
);

router.post(
  '/resend-otp',
  rateLimiter(2),
  otpResendValidator,
  req_validator(),
  otpControllers.resendOtp,
);

router.post(
  '/forgot-password',
  rateLimiter(2),
  forgotPasswordValidator,
  req_validator(),
  authController.forgotPassword,
);

router.patch(
  '/reset-password',
  rateLimiter(5),
  resetPasswordValidator,
  req_validator(),
  authController.resetPassword,
);

router.patch(
  '/change-password',
  rateLimiter(5),
  auth(),
  changePasswordValidator,
  req_validator(),
  authController.changePassword,
);

export const authRouts = router;
