import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import httpStatus from 'http-status';
import pick from '../../shared/pick';
import { PaginateOptions } from '../../helper/pagination.helper';
import config from '../../config';
import { PaymentService } from './payment.service';


const confirmPayment = catchAsync(async (req: Request, res: Response) => {

    const result = await PaymentService.confirmPayment(req?.query);

    res.redirect(result?.url);

    // sendResponse(res, {
    //   success: true,
    //   statusCode: httpStatus.OK,
    //   data: result,
    //   message: 'payment successful',
    // });
});

export const PaymentController = {
    confirmPayment
};