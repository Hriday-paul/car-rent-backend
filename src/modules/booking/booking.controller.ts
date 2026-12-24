import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import pick from '../../shared/pick';
import { PaginateOptions } from '../../helper/pagination.helper';
import { bookingService } from './booking.service';
import { PaymentService } from '../payment/payment.service';

const createBooking = catchAsync(async (req, res) => {
  const result = await bookingService.createBooking(
    pick(req.body, ['carId', 'fromDate', 'toDate', 'contactName', 'contactPhone']) as Parameters<
      typeof bookingService.createBooking
    >[0],
    req.user.id,
  );

  const checkoutSessionUrl = await PaymentService?.checkoutPayment({bookingId : result?.id});

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Booking created successfully',
    data: checkoutSessionUrl,
  });
});

const myBookings = catchAsync(async (req, res) => {
  const { data, meta } = await bookingService.getMyBookings(
    req.user.id,
    pick(req.query, ['status', 'carId']),
    pick(req.query, PaginateOptions),
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Your bookings retrieved successfully',
    data,
    meta,
  });
});

const carBookings = catchAsync(async (req, res) => {
  const { data, meta } = await bookingService.getOwnerBookings(
    req.user.id,
    pick(req.query, ['status', 'carId']),
    pick(req.query, PaginateOptions),
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Bookings of your cars retrieved successfully',
    data,
    meta,
  });
});

const allBookings = catchAsync(async (req, res) => {
  const { data, meta } = await bookingService.getAllBookings(
    pick(req.query, ['status', 'carId', 'customerId']),
    pick(req.query, PaginateOptions),
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Bookings retrieved successfully',
    data,
    meta,
  });
});

const carBookedPeriods = catchAsync(async (req, res) => {
  const result = await bookingService.getCarBookedPeriods(req.params.carId);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Booked periods retrieved successfully',
    data: result,
  });
});

const bookingDetails = catchAsync(async (req, res) => {
  const result = await bookingService.getBookingById(req.params.id, req.user);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Booking retrieved successfully',
    data: result,
  });
});

const updateStatus = catchAsync(async (req, res) => {
  const result = await bookingService.updateBookingStatus(req.params.id, req.body.status, req.user);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Booking status updated successfully',
    data: result,
  });
});

export const bookingController = {
  createBooking,
  myBookings,
  carBookings,
  allBookings,
  carBookedPeriods,
  bookingDetails,
  updateStatus,
};
