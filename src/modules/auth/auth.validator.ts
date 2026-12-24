import { body, ValidationChain } from 'express-validator';
import { Role } from '../../../generated/prisma/enums';

const emailRule = () =>
  body('email')
    .isString().withMessage('Email address required').bail()
    .trim().toLowerCase()
    .isEmail().withMessage('Invalid Email');

const requiredString = (field: string) =>
  body(field).isString().withMessage(`${field} is required`).bail()
    .notEmpty().withMessage(`${field} is required`);

// bcrypt only reads the first 72 bytes, so longer passwords are rejected
const newPasswordRule = (field: string) =>
  requiredString(field).bail()
    .isLength({ min: 8 }).withMessage(`${field} must be at least 8 characters`)
    .isLength({ max: 50 }).withMessage(`${field} must be at most 50 characters`);

const accountRules = (allowedRoles: Role[]): ValidationChain[] => [
  body('name').isString().withMessage('Name is required').bail()
    .trim().notEmpty().withMessage('Name is required'),
  body('phone').optional({ values: 'falsy' }).isString().trim()
    .isMobilePhone('any').withMessage('Invalid Phone number'),
  emailRule(),
  newPasswordRule('password'),
  body('role').optional().isIn(allowedRoles)
    .withMessage(`role must be one of: ${allowedRoles.join(', ')}`),
];

/** Public signup: ADMIN can never be self-assigned */
export const createAccountValidator = accountRules([Role.CUSTOMER, Role.OWNER]);

/** Used by admins to add any kind of user */
export const adminCreateAccountValidator = accountRules(Object.values(Role));

export const loginAccountValidator = [emailRule(), requiredString('password')];

/** `role` is only used when the account is new */
export const socialLoginValidator = [
  requiredString('idToken'),
  body('role').optional().isIn([Role.CUSTOMER, Role.OWNER])
    .withMessage(`role must be one of: ${Role.CUSTOMER}, ${Role.OWNER}`),
];

export const refreshTokenValidator = [requiredString('refreshToken')];

export const forgotPasswordValidator = [emailRule()];

export const resetPasswordValidator = [
  newPasswordRule('newPassword'),
  requiredString('confirmPassword'),
];

export const changePasswordValidator = [
  requiredString('oldPassword'),
  newPasswordRule('newPassword'),
  requiredString('confirmPassword'),
];
