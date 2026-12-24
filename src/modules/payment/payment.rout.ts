import { Router } from 'express';
import auth from '../../middleware/auth';
import { Role } from '../../../generated/prisma/enums';
import { PaymentController } from './payment.controller';

const router = Router();

// Stripe sends the browser here after checkout
router.get('/confirm-payment',
    PaymentController.confirmPayment);

// ---------- admin only ----------
// ?page&limit&sortBy=createdAt|amount&sortOrder&status=PAID|PENDING|FAILED|CANCELED|REFUNDED
router.get('/', auth(Role.ADMIN), PaymentController.allPayments);


export const PaymentRoutes = router;