import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { carService } from './car.service';
import config from '../../config';
import AppError from '../../error/AppError';
import pick from '../../shared/pick';
import { PaginateOptions } from '../../helper/pagination.helper';

const createCar = catchAsync(async (req, res) => {
  const files = req.files as Express.Multer.File[];

  const images = files ? files.map((file) => ({
    base_url: config.SERVER_URL!,
    path: "/" + file.path
  })) : [];

  //validate minimum 1 image is required
  if (images.length === 0) {
    throw new AppError(httpStatus.BAD_REQUEST, "At least one image is required for the car");
  }

  req.body.images = images;

  const result = await carService.addNewCar(req.body, req.user.id,);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Car added successfully',
    data: result,
  });
});

const updateCar = catchAsync(async (req, res) => {

  const files = req.files as Express.Multer.File[];

  const images = files ? files.map((file) => ({
    base_url: config.SERVER_URL!,
    path: "/" + file.path
  })) : [];

  req.body.images = images;

  const result = await carService.updateCarById(req.params.id, req.body, req?.user);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Car updated successfully',
    data: result,
  });
});

const allCars = catchAsync(async (req, res) => {
  const { data, meta } = await carService.getCars(
    pick(req.query, ['searchTerm', 'carType', 'brand']),
    pick(req.query, PaginateOptions),
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Cars retrieved successfully',
    data,
    meta,
  });
});

const deleteCar = catchAsync(async (req, res) => {
  await carService.deleteCarById(req.params.id, req.user);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Car deleted successfully',
  });
});

export const carController = { createCar, updateCar, deleteCar, allCars };
