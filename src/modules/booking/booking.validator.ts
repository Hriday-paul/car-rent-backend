import { body, param, query } from 'express-validator';
import { BookingStatus } from '../../../generated/prisma/enums';

const HOUR = 60 * 60 * 1000;

/** Booking limits, checked before the service runs */
export const BOOKING_LIMITS = {
  minHours: 1,
  maxDays: 30,
  /** how far ahead a booking may start */
  maxAdvanceDays: 365,
};

const statuses = Object.values(BookingStatus);

const dateRule = (field: 'fromDate' | 'toDate') =>
  body(field)
    .exists({ values: 'null' }).withMessage(`${field} is required`).bail()
    .isISO8601({ strict: true }).withMessage(`${field} must be an ISO 8601 date and time`).bail();

// POST /bookings
export const createBookingValidator = [
  body('carId')
    .exists({ values: 'null' }).withMessage('carId is required').bail()
    .isUUID().withMessage('Invalid car id'),

  dateRule('fromDate').custom((value: string) => {
    const from = new Date(value).getTime();
    if (from <= Date.now()) throw new Error('fromDate must be in the future');
    if (from > Date.now() + BOOKING_LIMITS.maxAdvanceDays * 24 * HOUR) {
      throw new Error(`fromDate must be within ${BOOKING_LIMITS.maxAdvanceDays} days`);
    }
    return true;
  }),

  dateRule('toDate').custom((value: string, { req }) => {
    const from = new Date(req.body.fromDate).getTime();
    const to = new Date(value).getTime();
    if (Number.isNaN(from)) return true; // reported by the fromDate rule
    if (to - from < BOOKING_LIMITS.minHours * HOUR) {
      throw new Error(`toDate must be at least ${BOOKING_LIMITS.minHours} hour after fromDate`);
    }
    if (to - from > BOOKING_LIMITS.maxDays * 24 * HOUR) {
      throw new Error(`A booking can last at most ${BOOKING_LIMITS.maxDays} days`);
    }
    return true;
  }),

  body('contactName')
    .exists({ values: 'null' }).withMessage('contactName is required').bail()
    .isString().withMessage('contactName must be a string').bail()
    .trim().notEmpty().withMessage('contactName is required')
    .isLength({ max: 100 }).withMessage('contactName must be at most 100 characters'),

  body('contactPhone')
    .exists({ values: 'null' }).withMessage('contactPhone is required').bail()
    .isString().withMessage('contactPhone must be a string').bail()
    .trim()
    .matches(/^\+?[0-9][0-9\s-]{5,19}$/).withMessage('contactPhone must be a valid phone number'),
];

const bookingIdRule = param('id').isUUID().withMessage('Invalid booking id');

// GET /bookings/:id
export const bookingIdValidator = [bookingIdRule];

// GET /bookings/car/:carId
export const carIdValidator = [param('carId').isUUID().withMessage('Invalid car id')];

// PATCH /bookings/:id/status
export const updateStatusValidator = [
  bookingIdRule,
  body('status')
    .exists({ values: 'null' }).withMessage('status is required').bail()
    .isIn(statuses).withMessage(`status must be one of: ${statuses.join(', ')}`),
];

// list filters: `status` takes comma-separated values
export const listBookingsValidator = [
  query('status')
    .optional()
    .isString().bail()
    .custom((value: string) => value.split(',').every(status => statuses.includes(status as BookingStatus)))
    .withMessage(`status must be one or more of: ${statuses.join(', ')}`),
  query(['carId', 'customerId']).optional().isUUID().withMessage((_v, { path }) => `Invalid ${path}`),
];
