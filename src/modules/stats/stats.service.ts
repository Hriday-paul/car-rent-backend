import { BookingStatus, PaymentStatus, Role } from '../../../generated/prisma/client';
import prisma from '../../shared/prisma';

/** How many months the "users joined" chart covers, the current one included */
const JOINED_MONTHS = 12;

type TMonthRow = { month: Date; count: number };

/** First day (UTC) of the month `back` months before this one */
const monthStart = (back: number) => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
};

/** `2026-03` for a date, in UTC like the database's month buckets */
const monthKey = (date: Date) => date.toISOString().slice(0, 7);

/**
 * Users (customers and owners, not admins) who signed up in each of the last 12 months,
 * oldest first. Months with no signups are included with 0.
 */
const usersJoinedByMonth = async () => {
  const from = monthStart(JOINED_MONTHS - 1);

  const rows = await prisma.$queryRaw<TMonthRow[]>`
    SELECT date_trunc('month', u."createdAt") AS month, COUNT(*)::int AS count
    FROM users u
    JOIN auths a ON a."userId" = u.id
    WHERE a.role <> 'ADMIN'::"Role" AND u."createdAt" >= ${from}
    GROUP BY 1
  `;
  const counts = new Map(rows.map(row => [monthKey(row.month), row.count]));

  return Array.from({ length: JOINED_MONTHS }, (_, i) => {
    const month = monthKey(monthStart(JOINED_MONTHS - 1 - i));
    return { month, count: counts.get(month) ?? 0 };
  });
};

/** Totals for the admin dashboard. Amounts are in USD, the currency Stripe charges. */
const getAdminStats = async () => {
  const [usersByRole, totalCars, bookingsByStatus, payments, usersJoined] = await Promise.all([
    prisma.auth.groupBy({ by: ['role'], _count: { _all: true } }),
    prisma.car.count(),
    prisma.booking.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.payment.groupBy({ by: ['status'], _count: { _all: true }, _sum: { amount: true } }),
    usersJoinedByMonth(),
  ]);

  const roleCount = (role: Role) => usersByRole.find(row => row.role === role)?._count._all ?? 0;
  const bookingCount = (status: BookingStatus) =>
    bookingsByStatus.find(row => row.status === status)?._count._all ?? 0;
  const payment = (status: PaymentStatus) => payments.find(row => row.status === status);

  return {
    users: {
      total: roleCount(Role.CUSTOMER) + roleCount(Role.OWNER),
      customers: roleCount(Role.CUSTOMER),
      owners: roleCount(Role.OWNER),
    },
    cars: { total: totalCars },
    bookings: {
      total: bookingsByStatus.reduce((sum, row) => sum + row._count._all, 0),
      pending: bookingCount(BookingStatus.PENDING),
      confirmed: bookingCount(BookingStatus.CONFIRMED),
      completed: bookingCount(BookingStatus.COMPLETED),
      canceled: bookingCount(BookingStatus.CANCELED),
    },
    payments: {
      /** money from PAID payments; refunded ones are not counted */
      received: payment(PaymentStatus.PAID)?._sum.amount ?? 0,
      paidCount: payment(PaymentStatus.PAID)?._count._all ?? 0,
      pendingCount: payment(PaymentStatus.PENDING)?._count._all ?? 0,
      refunded: payment(PaymentStatus.REFUNDED)?._sum.amount ?? 0,
    },
    usersJoinedByMonth: usersJoined,
  };
};

export const statsService = { getAdminStats };
