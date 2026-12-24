import { Router } from 'express';
import { Role } from '../../../generated/prisma/enums';
import auth from '../../middleware/auth';
import req_validator from '../../middleware/req_validation';
import { bookingController } from './booking.controller';
import {
  bookingIdValidator,
  carIdValidator,
  createBookingValidator,
  listBookingsValidator,
  updateStatusValidator,
} from './booking.validator';

const router = Router();

// customers book; the amount is calculated by the server
router.post('/', auth(Role.CUSTOMER), createBookingValidator, req_validator(), bookingController.createBooking);

// admin: every booking. ?status&carId&customerId&page&limit&sortBy&sortOrder
router.get('/', auth(Role.ADMIN), listBookingsValidator, req_validator(), bookingController.allBookings);

// the logged-in customer's bookings. ?status&carId&page&limit&sortBy&sortOrder
router.get('/my-bookings', auth(Role.CUSTOMER), listBookingsValidator, req_validator(), bookingController.myBookings);

// bookings of the logged-in owner's cars. ?status&carId&page&limit&sortBy&sortOrder
router.get('/car-bookings', auth(Role.OWNER), listBookingsValidator, req_validator(), bookingController.carBookings);

// public: periods in which a car is taken (no personal data)
router.get('/car/:carId', carIdValidator, req_validator(), bookingController.carBookedPeriods);

// customer, car owner or admin (checked in the service); after the fixed paths above
router.get('/:id', auth(), bookingIdValidator, req_validator(), bookingController.bookingDetails);

// car owner or admin; the rules are in bookingService.updateBookingStatus. Customers cannot change bookings.
router.patch('/:id/status', auth(Role.OWNER, Role.ADMIN), updateStatusValidator, req_validator(), bookingController.updateStatus);

export const bookingRoutes = router;
