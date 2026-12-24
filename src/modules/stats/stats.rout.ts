import { Router } from 'express';
import { Role } from '../../../generated/prisma/enums';
import auth from '../../middleware/auth';
import { statsController } from './stats.controller';

const router = Router();

// ---------- admin only ----------
router.get('/admin', auth(Role.ADMIN), statsController.getAdminStats);

export const statsRoutes = router;
