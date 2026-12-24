import moment from "moment";
import AppError from "../../error/AppError";
import { jobs } from "../../queues/jobs.name";
import prisma from "../../shared/prisma";
import { createCheckoutSession, stripe } from "./payment.util";
import httpStatus from "http-status";
import config from "../../config";
import fs from 'fs';
import path from 'path';
import { emailQueue } from "../../queues/email.queue";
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

const confirmPayment = async (query: Record<string, any>): Promise<{ url: string }> => {

    const { sessionId, paymentId } = query;

    const PaymentSession = await stripe.checkout.sessions.retrieve(sessionId);
    const paymentIntentId = PaymentSession.payment_intent as string;

    if (PaymentSession.status !== 'complete') {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            'Payment session is not completed',
        );
    }

    try {

        const existingPayment = await prisma.payment.findFirst({
            where: { id: paymentId },
            include: {}
        });

        if (!existingPayment) {
            throw new AppError(
                httpStatus.BAD_REQUEST,
                "Payment does not exist"
            );
        }

        if (existingPayment.status == "PAID") {
            //dublicate request
            // Payment is already completed, no need to mark it again
            return { url: `${config.BASE_URL}${config.success_url}` };
        }
        if (existingPayment.status === "FAILED") {
            //dublicate request
            // Payment is already failed, no need to mark it again
            return { url: `${config.BASE_URL}${config.cancel_url}` };
        }

        await prisma.$transaction(async (tx) => {

            //mark payment as complete
            await tx.payment.update({
                where: { id: paymentId },
                data: {
                    status : "PAID"
                }
            });

        })

        return { url: `${config.BASE_URL}${config.success_url}` };


    } catch (err: any) {
        //refund payment if any error occurs while marking payment as complete
        const refund = await stripe.refunds.create({
            payment_intent: paymentIntentId,
            reverse_transfer: true,
            refund_application_fee: true,
            metadata: {
                paymentId
            }
        });

        return { url: `${config.BASE_URL}${config.cancel_url}` };
    }

};

export const PaymentService = {
    checkoutPayment,
    confirmPayment
};