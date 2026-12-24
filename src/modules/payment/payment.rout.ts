import { Router } from 'express';
import auth from '../../middleware/auth';
import req_validator from '../../middleware/req_validation';
import { Role } from '../../../generated/prisma/enums';
import { PaymentController } from './payment.controler';

const router = Router();


// router.get(
//   '/paymentbyuserId/:id',
//   auth(USER_ROLE.school_admin),
//   paymentsController.getPaymentsByUserIdWithParams,
// );

router.get('/confirm-payment',
    PaymentController.confirmPayment);


export const PaymentRoutes = router;