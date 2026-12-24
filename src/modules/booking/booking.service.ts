import httpStatus from 'http-status';

import { BookingStatus, Prisma, Role } from '../../../generated/prisma/client';
import AppError from '../../error/AppError';
import prisma from '../../shared/prisma';
import { paginationHelper, TPaginationOptions } from '../../helper/pagination.helper';

type TUser = { id: string; role: string };

const HOUR = 60 * 60 * 1000;

/** Bookings in these statuses hold the car: no other booking may overlap them */
export const ACTIVE_STATUSES: BookingStatus[] = [BookingStatus.PENDING, BookingStatus.CONFIRMED];

/** Every allowed status change. CANCELED and COMPLETED are final. */
const TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  PENDING: [BookingStatus.CONFIRMED, BookingStatus.CANCELED],
  CONFIRMED: [BookingStatus.CANCELED, BookingStatus.COMPLETED],
  CANCELED: [],
  COMPLETED: [],
};

const SORTABLE = ['createdAt', 'fromDate', 'toDate', 'amount'];

/** Car summary shown with a booking */
const carSummary = {
  select: {
    id: true,
    title: true,
    brand: true,
    model: true,
    rate: true,
    ownerId: true,
    pictures: { take: 1, orderBy: { createdAt: 'asc' }, select: { url: true } },
  },
} satisfies Prisma.CarDefaultArgs;

/**
 * Shown only to the booking's customer, the car's owner and admins: the owner needs a way to reach the customer.
 * Never auth data.
 */
const customerSummary = {
  select: { id: true, name: true, email: true, phone: true, picture: { select: { url: true } } },
} satisfies Prisma.UserDefaultArgs;

const bookingInclude = {
  car: carSummary,
  customer: customerSummary,
  // null until the customer starts a payment (task T9)
  payment: { select: { id: true, status: true, amount: true, tranId: true, createdAt: true } },
} satisfies Prisma.BookingInclude;

/** Price for a period: the hourly rate times the started hours, rounded to cents */
export const calculateAmount = (rate: number, fromDate: Date, toDate: Date) => {
  const hours = Math.ceil((toDate.getTime() - fromDate.getTime()) / HOUR);
  return Math.round(rate * hours * 100) / 100;
};

const createBooking = async (
  payload: { carId: string; fromDate: string; toDate: string; contactName: string; contactPhone: string },
  customerId: string,
) => {
  const { carId, contactName, contactPhone } = payload;
  const fromDate = new Date(payload.fromDate);
  const toDate = new Date(payload.toDate);

  return prisma.$transaction(async tx => {
    // Lock the car row: bookings of one car are then created one at a time,
    // so two simultaneous requests cannot both pass the overlap check.
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM cars WHERE id = ${carId} FOR UPDATE`;
    if (locked.length === 0) {
      throw new AppError(httpStatus.NOT_FOUND, 'Car does not exist');
    }

    const car = await tx.car.findUniqueOrThrow({ where: { id: carId }, select: { ownerId: true, rate: true } });

    if (car.ownerId === customerId) {
      throw new AppError(httpStatus.BAD_REQUEST, 'You cannot book your own car');
    }
    if (!car.rate || car.rate <= 0) {
      throw new AppError(httpStatus.CONFLICT, 'This car has no price yet and cannot be booked');
    }

    const overlapping = await tx.booking.findFirst({
      where: {
        carId,
        status: { in: ACTIVE_STATUSES },
        fromDate: { lt: toDate },
        toDate: { gt: fromDate },
      },
      select: { id: true },
    });
    if (overlapping) {
      throw new AppError(httpStatus.CONFLICT, 'The car is already booked for part of this period');
    }

    return tx.booking.create({
      data: {
        carId,
        customerId,
        contactName,
        contactPhone,
        fromDate,
        toDate,
        amount: calculateAmount(car.rate, fromDate, toDate),
      },
      include: bookingInclude,
    });
  });
};

/** Builds the list filter shared by every list endpoint */
const listWhere = (filters: Record<string, unknown>): Prisma.BookingWhereInput => {
  const where: Prisma.BookingWhereInput = {};
  if (filters.status) {
    where.status = { in: (filters.status as string).split(',') as BookingStatus[] };
  }
  if (filters.carId) where.carId = filters.carId as string;
  if (filters.customerId) where.customerId = filters.customerId as string;
  return where;
};

const listBookings = async (where: Prisma.BookingWhereInput, options: TPaginationOptions) => {
  const { limit, skip, sortBy, sortOrder, page } = paginationHelper.calculatePagination(options, SORTABLE);

  const [data, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      skip,
      take: limit,
      orderBy: { [sortBy]: sortOrder },
      include: bookingInclude,
    }),
    prisma.booking.count({ where }),
  ]);

  return { data, meta: paginationHelper.generatePaginationMeta({ page, limit, total }) };
};

/** The logged-in customer's bookings */
const getMyBookings = (customerId: string, filters: Record<string, unknown>, options: TPaginationOptions) =>
  listBookings({ ...listWhere({ status: filters.status, carId: filters.carId }), customerId }, options);

/** Bookings of the logged-in owner's cars */
const getOwnerBookings = (ownerId: string, filters: Record<string, unknown>, options: TPaginationOptions) =>
  listBookings({ ...listWhere({ status: filters.status, carId: filters.carId }), car: { ownerId } }, options);

/** Every booking (admin) */
const getAllBookings = (filters: Record<string, unknown>, options: TPaginationOptions) =>
  listBookings(listWhere(filters), options);

/** Periods in which a car is taken, for showing availability. No personal data. */
const getCarBookedPeriods = async (carId: string) => {
  const car = await prisma.car.findUnique({ where: { id: carId }, select: { id: true } });
  if (!car) {
    throw new AppError(httpStatus.NOT_FOUND, 'Car does not exist');
  }

  return prisma.booking.findMany({
    where: { carId, status: { in: ACTIVE_STATUSES }, toDate: { gt: new Date() } },
    orderBy: { fromDate: 'asc' },
    select: { fromDate: true, toDate: true },
  });
};

/** Only the customer, the car's owner and admins can see a booking */
const getBookingById = async (bookingId: string, user: TUser) => {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: bookingInclude });

  if (!booking) {
    throw new AppError(httpStatus.NOT_FOUND, 'Booking does not exist');
  }
  if (booking.customerId !== user.id && booking.car.ownerId !== user.id && user.role !== Role.ADMIN) {
    throw new AppError(httpStatus.FORBIDDEN, 'Access denied');
  }

  return booking;
};

/**
 * Status rules:
 * - customer: none; customers only see their bookings
 * - car owner: confirm or cancel, at any time
 * - admin: any allowed change, at any time
 */
const updateBookingStatus = async (bookingId: string, status: BookingStatus, user: TUser) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { car: { select: { ownerId: true } } },
  });

  if (!booking) {
    throw new AppError(httpStatus.NOT_FOUND, 'Booking does not exist');
  }

  const isAdmin = user.role === Role.ADMIN;
  const isOwner = booking.car.ownerId === user.id;

  // only the car's owner (or an admin) decides; the customer cannot change the booking
  if (!isAdmin && !isOwner) {
    throw new AppError(httpStatus.FORBIDDEN, 'Only the owner of the car can change this booking');
  }

  if (!TRANSITIONS[booking.status].includes(status)) {
    throw new AppError(
      httpStatus.CONFLICT,
      `A ${booking.status.toLowerCase()} booking cannot be changed to ${status.toLowerCase()}`,
    );
  }

  // owners have no time limit (decided 2026-12-24)
  if (!isAdmin && status !== BookingStatus.CONFIRMED && status !== BookingStatus.CANCELED) {
    throw new AppError(httpStatus.FORBIDDEN, 'You can only confirm or cancel a booking');
  }

  // only change it if nobody changed it since it was read
  const { count } = await prisma.booking.updateMany({
    where: { id: bookingId, status: booking.status },
    data: { status },
  });
  if (count === 0) {
    throw new AppError(httpStatus.CONFLICT, 'The booking was changed meanwhile. Reload it and try again');
  }

  return prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, include: bookingInclude });
};

export const bookingService = {
  createBooking,
  getMyBookings,
  getOwnerBookings,
  getAllBookings,
  getCarBookedPeriods,
  getBookingById,
  updateBookingStatus,
};
