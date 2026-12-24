import { Router } from 'express';
import { Role } from '../../../generated/prisma/enums';
import auth from '../../middleware/auth';
import parseData from '../../middleware/parseData';
import req_validator from '../../middleware/req_validation';
import { localImageUpload } from '../../utils/localUpload';
import { userController } from './user.controller';
import { roleUpdateValidator, statusUpdateValidator, updateProfileValidator } from './user.validator';

const router = Router();

// profile pictures go to public/uploads/users, served at /uploads/users/<file>
const profilePicture = localImageUpload('users', 1).single('picture');

// ---------- any logged-in user ----------
router.get('/my-profile', auth(), userController.getMyProfile);

// multipart/form-data: `data` (JSON string) + optional `picture` file. Plain JSON also works.
router.patch(
  '/update-my-profile',
  auth(),
  profilePicture,
  parseData(),
  updateProfileValidator,
  req_validator(),
  userController.updateMyProfile,
);

router.delete('/delete-account', auth(Role.CUSTOMER, Role.OWNER), userController.deleteMyAccount);

// ---------- admin only ----------
router.get('/', auth(Role.ADMIN), userController.allUsers);

router.patch(
  '/status/:id',
  auth(Role.ADMIN),
  statusUpdateValidator,
  req_validator(),
  userController.updateUserStatus,
);

// body: { role: "CUSTOMER" | "OWNER" }
router.patch(
  '/role/:id',
  auth(Role.ADMIN),
  roleUpdateValidator,
  req_validator(),
  userController.updateUserRole,
);

router.delete('/delete-account/:id', auth(Role.ADMIN), userController.deleteUser);

router.get('/:id', auth(Role.ADMIN), userController.userDetails);

export const userRoutes = router;
