import { body } from 'express-validator';
import { Role } from '../../../generated/prisma/enums';

export const statusUpdateValidator = [
  body('status').isBoolean({ strict: true }).withMessage('status must be boolean'),
];

/** Admins switch accounts between customer and owner; nobody is made admin through the API */
export const roleUpdateValidator = [
  body('role').isIn([Role.CUSTOMER, Role.OWNER]).withMessage(`role must be ${Role.CUSTOMER} or ${Role.OWNER}`),
];

const optionalText = (field: string) =>
  body(field).optional({ values: 'null' }).isString().withMessage(`${field} must be a string`)
    .trim().isLength({ max: 255 }).withMessage(`${field} is too long`);

export const updateProfileValidator = [
  body('name').optional().isString().withMessage('Name must be a string')
    .trim().notEmpty().withMessage('Name is required'),
  body(['phone', 'whatsapp']).optional({ values: 'falsy' }).isString().trim()
    .isMobilePhone('any').withMessage('Invalid Phone number'),
  optionalText('address'),
];
