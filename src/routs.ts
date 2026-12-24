import { Router } from 'express';
import { authRouts } from './modules/auth/auth.rout';
import { bookingRoutes } from './modules/booking/booking.rout';
import { carRoutes } from './modules/car/car.rout';
import { userRoutes } from './modules/user/user.rout';
import { PaymentRoutes } from './modules/payment/payment.rout';
import { statsRoutes } from './modules/stats/stats.rout';

const router = Router();

const moduleRoutes = [
  { path: '/auth', route: authRouts },
  { path: '/users', route: userRoutes },
  { path: '/cars', route: carRoutes },
  { path: '/bookings', route: bookingRoutes },
  {
        path: '/payments',
        route: PaymentRoutes,
    },
  { path: '/stats', route: statsRoutes },

];

moduleRoutes.forEach(({ path, route }) => router.use(path, route));

export default router;
