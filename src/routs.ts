import { Router } from 'express';
import { authRouts } from './modules/auth/auth.rout';
import { carRoutes } from './modules/car/car.rout';
import { userRoutes } from './modules/user/user.rout';

const router = Router();

const moduleRoutes = [
  { path: '/auth', route: authRouts },
  { path: '/users', route: userRoutes },
  { path: '/cars', route: carRoutes },
];

moduleRoutes.forEach(({ path, route }) => router.use(path, route));

export default router;
