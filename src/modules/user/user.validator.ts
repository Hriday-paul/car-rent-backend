import { body } from 'express-validator';

export const statusUpdateValidator = [
  body('status').isBoolean({ strict: true }).withMessage('status must be boolean'),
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
