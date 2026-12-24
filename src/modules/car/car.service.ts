import httpStatus from 'http-status';

import { BookingStatus, Car, CarType, Prisma, Role } from "../../../generated/prisma/client";
import AppError from "../../error/AppError";
import prisma from "../../shared/prisma";
import { paginationHelper, TPaginationOptions } from '../../helper/pagination.helper';
import pick from '../../shared/pick';
import { deleteLocalUpload, TStoredFile } from '../../utils/localUpload';
import { CAR_FIELDS } from './car.validator';

/** Only allow-listed fields reach the database: ownerId, id or pictures can never come from the body */
const carFields = (payload: Record<string, unknown>) => pick(payload, [...CAR_FIELDS]);

const addNewCar = async (payload: Record<string, unknown>, images: TStoredFile[], ownerId: string) => {
  return prisma.car.create({
    data: {
      ...(carFields(payload) as Omit<Prisma.CarUncheckedCreateInput, 'ownerId'>),
      ownerId,
      pictures: { create: images },
    },
    include: { pictures: true },
  });
};

const getCars = async (query: Record<string, unknown>, options: TPaginationOptions) => {

  const { searchTerm, brand, carType } = query;
  const { limit, skip, sortBy, sortOrder, page } = paginationHelper.calculatePagination(options);

  const AndConditions: Prisma.CarWhereInput[] = [];

  // Filter by multiple car types
  if (carType) {
    const splitCarTypes = (carType as string).split(",");

    AndConditions.push({
      car_type: {
        in: splitCarTypes as CarType[],
      },
    });
  }

  // Filter by brand
  if (brand) {
    const splitBrands = (brand as string).split(",");

    AndConditions.push({
      brand: {
        in: splitBrands,
        mode: "insensitive",
      },
    });
  }

  // Search across multiple fields
  if (searchTerm) {
    AndConditions.push({
      OR: [
        {
          title: {
            contains: searchTerm as string,
            mode: "insensitive",
          },
        },
        {
          brand: {
            contains: searchTerm as string,
            mode: "insensitive",
          },
        },
        {
          model: {
            contains: searchTerm as string,
            mode: "insensitive",
          },
        },
        {
          body_type: {
            contains: searchTerm as string,
            mode: "insensitive",
          },
        },
        {
          color: {
            contains: searchTerm as string,
            mode: "insensitive",
          },
        },
      ],
    });
  }

  const whereConditions: Prisma.CarWhereInput = AndConditions.length > 0 ? { AND: AndConditions } : {};

  const cars = await prisma.car.findMany({
    where: whereConditions,
    
    skip,
    take: limit,
    orderBy: { [sortBy]: sortOrder },
    include: {
      pictures: true
    },
  });

  const carsCount = await prisma.car.count({ where: whereConditions })

  return { data: cars, meta: paginationHelper.generatePaginationMeta({ page, limit, total: carsCount }) };


}

/** The logged-in owner's cars, newest first, with pagination */
const getMyCars = async (ownerId: string, options: TPaginationOptions) => {
  const { limit, skip, sortBy, sortOrder, page } = paginationHelper.calculatePagination(options, [
    'createdAt', 'rate', 'title',
  ]);

  const where: Prisma.CarWhereInput = { ownerId };

  const [cars, total] = await Promise.all([
    prisma.car.findMany({
      where,
      skip,
      take: limit,
      orderBy: { [sortBy]: sortOrder },
      include: { pictures: true },
    }),
    prisma.car.count({ where }),
  ]);

  return { data: cars, meta: paginationHelper.generatePaginationMeta({ page, limit, total }) };
};

/** Public car details. Only the owner's public profile is included, never their auth data. */
const getCarById = async (carId: string) => {
  const car = await prisma.car.findUnique({
    where: { id: carId },
    include: {
      pictures: { orderBy: { createdAt: 'asc' } },
      owner: { select: { id: true, name: true, picture: { select: { url: true } } } },
    },
  });

  if (!car) {
    throw new AppError(httpStatus.NOT_FOUND, "Car does not exist");
  }

  return car;
}

const updateCarById = async (
  carId: string,
  carData: Record<string, unknown> & { dltCar?: { carId: string }[] },
  images: TStoredFile[],
  user: { id: string; role: string },
) => {
  // Check car existence and ownership
  const car = await prisma.car.findUnique({ where: { id: carId } });

  if (!car) {
    throw new AppError(httpStatus.NOT_FOUND, "Car does not exist");
  }

  if (car.ownerId !== user?.id && user?.role !== Role.ADMIN) {
    throw new AppError(httpStatus.FORBIDDEN, "Access denied");
  }

  // `dltCar` holds the ids of pictures to remove; only this car's pictures can match
  const removeIds = (carData.dltCar ?? []).map(item => item.carId);
  const removed = removeIds.length
    ? await prisma.carPicture.findMany({ where: { carId, id: { in: removeIds } } })
    : [];

  // a car needs at least one picture, as when it is added
  if (removed.length > 0) {
    const pictureCount = await prisma.carPicture.count({ where: { carId } });
    if (pictureCount - removed.length + images.length < 1) {
      throw new AppError(httpStatus.BAD_REQUEST, "A car needs at least one picture");
    }
  }

  const updatedCar = await prisma.car.update({
    where: { id: carId },
    data: {
      ...(carFields(carData) as Prisma.CarUpdateInput),
      pictures: {
        ...(removed.length && { deleteMany: { id: { in: removed.map(picture => picture.id) } } }),
        ...(images.length && { create: images }),
      },
    },
    include: { pictures: true },
  });

  await Promise.all(removed.map(picture => deleteLocalUpload(picture.key)));

  return updatedCar;
};

const deleteCarById = async (carId: string, user: { id: string; role: string }) => {
  //check car exist
  const car = await prisma.car.findFirst({ where: { id: carId }, include: { pictures: true } });
  if (!car) {
    throw new AppError(httpStatus.NOT_FOUND, "Car does not exist")
  }

  //check the car owner
  if (car.ownerId !== user?.id && user?.role !== Role.ADMIN) {
    throw new AppError(httpStatus.FORBIDDEN, "Access denied")
  }

  // same row lock as booking creation, so no booking can be added between the check and the delete
  const deletedCar = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM cars WHERE id = ${carId} FOR UPDATE`;

    const activeBooking = await tx.booking.findFirst({
      where: { carId, status: { in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] } },
      select: { id: true },
    });
    if (activeBooking) {
      throw new AppError(httpStatus.CONFLICT, "The car has pending or confirmed bookings and cannot be deleted");
    }

    return tx.car.delete({ where: { id: carId } });
  });

  // the picture rows are deleted with the car (cascade); remove their files too
  await Promise.all(car.pictures.map(picture => deleteLocalUpload(picture.key)));

  return deletedCar;
}

export const carService = {
  addNewCar,
  getCarById,
  updateCarById,
  deleteCarById,
  getCars,
  getMyCars,
};