import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { carService } from './car.service';
import AppError from '../../error/AppError';
import pick from '../../shared/pick';
import { PaginateOptions } from '../../helper/pagination.helper';
import { toStoredFile } from '../../utils/localUpload';

// multipart/form-data: `data` (JSON string of the car fields) + `images` files
const createCar = catchAsync(async (req, res) => {
  const images = ((req.files as Express.Multer.File[]) ?? []).map(toStoredFile);

  if (images.length === 0) {
    throw new AppError(httpStatus.BAD_REQUEST, "At least one image is required for the car");
  }

  const result = await carService.addNewCar(req.body, images, req.user.id);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Car added successfully',
    data: result,
  });
});

const updateCar = catchAsync(async (req, res) => {
  const images = ((req.files as Express.Multer.File[]) ?? []).map(toStoredFile);

  const result = await carService.updateCarById(req.params.id, req.body, images, req.user);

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

const myCars = catchAsync(async (req, res) => {
  const { data, meta } = await carService.getMyCars(req.user.id, pick(req.query, PaginateOptions));
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Your cars retrieved successfully',
    data,
    meta,
  });
});

const carDetails = catchAsync(async (req, res) => {
  const result = await carService.getCarById(req.params.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Car details retrieved successfully',
    data: result,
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

export const carController = { createCar, updateCar, deleteCar, allCars, myCars, carDetails };
