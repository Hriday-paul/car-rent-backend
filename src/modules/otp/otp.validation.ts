import { body } from 'express-validator';
import { forgotPasswordValidator } from '../auth/auth.validator';

export const otpVerifyValidator = [
  body('otp').isString().withMessage('otp is required').bail()
    .trim().matches(/^\d{6}$/).withMessage('otp must be 6 digits'),
];

// same shape as forgot-password: { email }
export const otpResendValidator = forgotPasswordValidator;
