import { Router } from 'express';
import { Role } from '../../../generated/prisma/enums';
import auth from '../../middleware/auth';
import req_validator from '../../middleware/req_validation';
import { carController } from './car.controller';
import { addCarValidator, carIdValidator, updateCarValidator } from './car.validator';
import { localImageUpload } from '../../utils/localUpload';
import parseData from '../../middleware/parseData';

const router = Router();

// car pictures go to public/uploads/cars, served at /uploads/cars/<file>
const carImages = localImageUpload('cars', 10).array('images', 10);

// only owners list cars
router.post('/', auth(Role.OWNER), carImages, parseData(), addCarValidator, req_validator(), carController.createCar);

router.get('/', carController.allCars);

// the logged-in owner's cars: ?page&limit&sortBy(createdAt|rate|title)&sortOrder
router.get('/my-cars', auth(Role.OWNER), carController.myCars);

// public car details; after /my-cars so that path is not read as an id
router.get('/:id', carIdValidator, req_validator(), carController.carDetails);

// owners change their own cars, admins any car (checked in the service)
router.patch(
  '/:id',
  auth(Role.OWNER, Role.ADMIN),
  carImages, parseData(),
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
