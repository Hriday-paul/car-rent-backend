import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import httpStatus from 'http-status';
import pick from '../../shared/pick';
import { PaginateOptions } from '../../helper/pagination.helper';
import config from '../../config';
import { PaymentService } from './payment.service';


// Stripe redirects the browser here, so every outcome is a redirect to a page, never a JSON error
const confirmPayment = catchAsync(async (req: Request, res: Response) => {
    try {
        const result = await PaymentService.confirmPayment(req.query);
        res.redirect(result.url);
    } catch (error) {
        console.error('confirm-payment failed:', (error as Error).message);
        res.redirect(`${config.BASE_URL}${config.cancel_url}`);
    }
});

const allPayments = catchAsync(async (req: Request, res: Response) => {
    const { data, meta } = await PaymentService.getAllPayments(
        pick(req.query, ['status']),
        pick(req.query, PaginateOptions),
    );
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: 'Payments retrieved successfully',
        data,
        meta,
    });
});

export const PaymentController = {
    confirmPayment,
    allPayments,
};