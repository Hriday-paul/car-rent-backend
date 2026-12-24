import { body, param } from 'express-validator';
import { CarType, DriveType } from '../../../generated/prisma/enums';

/** Every field a car request may set. The service saves only these, so ownerId can never come from the body. */
export const CAR_FIELDS = [
  'rate', 'car_type', 'brand', 'model', 'body_type', 'mileage', 'year', 'engine', 'color',
  'fuel_type', 'transmission', 'gear_box', 'drive_type', 'air_condition', 'seat',
] as const;

const MAX_YEAR = new Date().getFullYear() + 1;

const carTypes = Object.values(CarType);
const driveTypes = Object.values(DriveType);

/** Message that names the field, for rules shared by several fields */
const named = (text: string) => (_value: unknown, { path }: { path: string }) => `${path} ${text}`;

/** Fields that are optional both when adding and when editing a car. null clears them. */
const optionalCarRules = [
  body('car_type')
    .optional()
    .isIn(carTypes).withMessage(`car_type must be one of: ${carTypes.join(', ')}`),

  body('drive_type')
    .optional({ values: 'null' })
    .isIn(driveTypes).withMessage(`drive_type must be one of: ${driveTypes.join(', ')}`),

  body(['body_type', 'engine', 'color', 'fuel_type', 'transmission', 'gear_box'])
    .optional({ values: 'null' })
    .isString().withMessage(named('must be a string')).bail()
    .trim().notEmpty().withMessage(named('cannot be empty'))
    .isLength({ max: 100 }).withMessage(named('must be at most 100 characters')),

  body('mileage')
    .optional({ values: 'null' })
    .isFloat({ min: 0 }).withMessage('mileage must be 0 or more')
    .toFloat(),

  body('year')
    .optional({ values: 'null' })
    .isInt({ min: 1950, max: MAX_YEAR }).withMessage(`year must be a whole number from 1950 to ${MAX_YEAR}`)
    .toInt(),

  body('seat')
    .optional({ values: 'null' })
    .isInt({ min: 1, max: 100 }).withMessage('seat must be a whole number from 1 to 100')
    .toInt(),

  body('air_condition')
    .optional({ values: 'null' })
    .isBoolean({ strict: true }).withMessage('air_condition must be true or false'),
];

// POST /cars: rate, brand and model are required
export const addCarValidator = [
  body('rate')
    .exists({ values: 'null' }).withMessage('rate is required').bail()
    .isFloat({ gt: 0, max: 1_000_000 }).withMessage('rate must be a positive number')
    .toFloat(),

  body(['brand', 'model'])
    .exists({ values: 'null' }).withMessage(named('is required')).bail()
    .isString().withMessage(named('must be a string')).bail()
    .trim().notEmpty().withMessage(named('is required'))
    .isLength({ max: 100 }).withMessage(named('must be at most 100 characters')),

  ...optionalCarRules,
];

const carIdRule = param('id').isUUID().withMessage('Invalid car id');

// PATCH /cars/:id: every field optional, at least one needed. rate, brand and model cannot be null.
export const updateCarValidator = [
  carIdRule,

  body('rate')
    .optional()
    .isFloat({ gt: 0, max: 1_000_000 }).withMessage('rate must be a positive number')
    .toFloat(),

  body(['brand', 'model'])
    .optional()
    .isString().withMessage(named('must be a string')).bail()
    .trim().notEmpty().withMessage(named('cannot be empty'))
    .isLength({ max: 100 }).withMessage(named('must be at most 100 characters')),

  ...optionalCarRules,

  body().custom(value => CAR_FIELDS.some(name => value?.[name] !== undefined))
    .withMessage('Send at least one field to update'),
];

// DELETE /cars/:id
export const carIdValidator = [carIdRule];
