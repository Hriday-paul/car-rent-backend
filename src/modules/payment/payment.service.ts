import AppError from "../../error/AppError";
import prisma from "../../shared/prisma";
import { createCheckoutSession, stripe } from "./payment.util";
import httpStatus from "http-status";
import config from "../../config";
import { PaymentStatus, Prisma } from "../../../generated/prisma/client";
import { paginationHelper, TPaginationOptions } from "../../helper/pagination.helper";
import generateRandomString from "../../utils/generateRandomString";

const checkoutPayment = async ({ bookingId }: { bookingId: string }) => {

    const booking = await prisma.booking.findFirst({
        where: { id: bookingId }, include: {
            customer: true, car: {
                include: {
                    pictures: true
                }
            }
        }
    })

    if (!booking) {
        throw new AppError(httpStatus.NOT_FOUND, "Booking not found for payment")
    }

    const tranId = generateRandomString(10);

    const payment = await prisma.payment.create({
        data: {
            amount: booking?.amount,
            bookingId: booking?.id,
            customerId: booking?.customerId,
            tranId
        }
    });

    // generate payment link
    const checkoutSession = await createCheckoutSession({
        // customerId: customer.id,
        products: [
            {
                name: booking?.car?.title,
                amount: booking?.amount,
                images: booking?.car?.pictures.map(i => i?.url),
                quantity: 1,
            }
        ],
        user_email: booking?.customer?.email,
        paymentId: payment?.id
    });

    return checkoutSession?.url

}

const successUrl = () => `${config.BASE_URL}${config.success_url}`;
const cancelUrl = () => `${config.BASE_URL}${config.cancel_url}`;

/**
 * Stripe sends the customer here after checkout (`success_url`). The payment is taken from the
 * session Stripe returns, never from the URL, and is marked PAID only when Stripe says the session
 * is paid for the payment's own amount. Repeated calls are harmless.
 */
const confirmPayment = async (query: Record<string, unknown>): Promise<{ url: string }> => {
    const sessionId = typeof query.sessionId === 'string' ? query.sessionId : '';
    if (!sessionId.startsWith('cs_')) {
        return { url: cancelUrl() };
    }

    let session;
    try {
        session = await stripe.checkout.sessions.retrieve(sessionId);
    } catch (error) {
        console.error('Stripe session lookup failed:', (error as Error).message);
        return { url: cancelUrl() };
    }

    const paymentId = session.client_reference_id;
    if (!paymentId) {
        return { url: cancelUrl() };
    }

    const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) {
        console.error(`Stripe session ${session.id} names payment ${paymentId}, which does not exist`);
        return { url: cancelUrl() };
    }

    if (payment.status === 'PAID') {
        return { url: successUrl() }; // repeated callback
    }

    const paid = session.status === 'complete' && session.payment_status === 'paid';
    if (!paid) {
        return { url: cancelUrl() };
    }

    // the amount Stripe charged must be the amount the backend calculated
    const expected = Math.round(payment.amount * 100);
    if (session.amount_total !== expected || session.currency !== 'usd') {
        console.error(
            `Payment ${payment.id}: Stripe charged ${session.amount_total} ${session.currency}, expected ${expected} usd`,
        );
        return { url: cancelUrl() };
    }

    // only a PENDING payment changes, so two simultaneous callbacks mark it once
    const { count } = await prisma.payment.updateMany({
        where: { id: payment.id, status: 'PENDING' },
        data: { status: 'PAID' },
    });
    if (count === 0) {
        const current = await prisma.payment.findUnique({ where: { id: payment.id }, select: { status: true } });
        if (current?.status === 'PAID') return { url: successUrl() };

        // charged, but the payment was failed or canceled meanwhile: give the money back
        console.error(`Payment ${payment.id} is ${current?.status} but Stripe charged it: refunding`);
        await stripe.refunds
            .create({ payment_intent: session.payment_intent as string, metadata: { paymentId: payment.id } })
            .catch(error => console.error(`Refund for payment ${payment.id} failed:`, (error as Error).message));
        return { url: cancelUrl() };
    }

    return { url: successUrl() };
};

/** What the admin payments table shows: the customer and the booked car. Never auth data. */
const paymentInclude = {
    customer: { select: { id: true, name: true, email: true, phone: true, picture: { select: { url: true } } } },
    booking: {
        select: {
            id: true,
            fromDate: true,
            toDate: true,
            status: true,
            car: {
                select: {
                    id: true,
                    title: true,
                    brand: true,
                    model: true,
                    pictures: { take: 1, orderBy: { createdAt: 'asc' }, select: { url: true } },
                },
            },
        },
    },
} satisfies Prisma.PaymentInclude;

/** Every payment (admin), newest first by default. `status` filters by one PaymentStatus. */
const getAllPayments = async (filters: { status?: unknown }, options: TPaginationOptions) => {
    const { limit, skip, page, sortBy, sortOrder } = paginationHelper.calculatePagination(options, [
        'createdAt', 'amount',
    ]);

    const where: Prisma.PaymentWhereInput = {};
    if (Object.values(PaymentStatus).includes(filters.status as PaymentStatus)) {
        where.status = filters.status as PaymentStatus;
    }

    const [data, total] = await Promise.all([
        prisma.payment.findMany({ where, skip, take: limit, orderBy: { [sortBy]: sortOrder }, include: paymentInclude }),
        prisma.payment.count({ where }),
    ]);

    return { data, meta: paginationHelper.generatePaginationMeta({ page, limit, total }) };
};

export const PaymentService = {
    checkoutPayment,
    confirmPayment,
    getAllPayments,
};