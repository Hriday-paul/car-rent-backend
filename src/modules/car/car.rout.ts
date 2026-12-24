import { Router } from 'express';
import { Role } from '../../../generated/prisma/enums';
import auth from '../../middleware/auth';
import req_validator from '../../middleware/req_validation';
import { carController } from './car.controller';
import { addCarValidator, carIdValidator, updateCarValidator } from './car.validator';
import { image_Upload } from '../../utils/s3';
import parseData from '../../middleware/parseData';

const router = Router();

// only owners list cars
router.post('/', auth(Role.OWNER), image_Upload.array('images'), parseData(), addCarValidator, req_validator(), carController.createCar);

router.get('/', carController.allCars);

// owners change their own cars, admins any car (checked in the service)
router.patch(
  '/:id',
  auth(Role.OWNER, Role.ADMIN),
  image_Upload.array('images'), parseData(),
  updateCarValidator,
  req_validator(),
  carController.updateCar,
);

router.delete(
  '/:id',
  auth(Role.OWNER, Role.ADMIN),
  carIdValidator,
  req_validator(),
  carController.deleteCar,
);

export const carRoutes = router;
