import httpStatus from 'http-status';

import { Car, CarType, Prisma, Role } from "../../../generated/prisma/client";
import AppError from "../../error/AppError";
import prisma from "../../shared/prisma";
import { paginationHelper, TPaginationOptions } from '../../helper/pagination.helper';

type CarImage = {
  images: { key: string, url: string }[],
}

const addNewCar = async (payload: Car & CarImage, userId: string): Promise<any> => {

  const { images, ...carData } = payload;

  const newCar = await prisma.car.create({
    data: {
      ...carData,
      pictures: {
        create: images
      },
      ownerId: userId,
    },
  });

  return newCar;

}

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

const getCarById = async (carId: string): Promise<Car | null> => {
  const car = await prisma.car.findUnique({
    where: {
      id: carId,
      include: {
        pictures: true,
        owner: true
      },
    },
  });

  return car;
}

const updateCarById = async (
  carId: string,
  carData: Partial<Car> & {
    images?: { url: string; key: string }[];
    dltCar?: { carId: string }[];
  },
  user : {id : string, role : string}
): Promise<Car | null> => {

  // Check car existence and ownership
  const car = await prisma.car.findUnique({
    where: { id: carId },
  });

  if (!car) {
    throw new AppError(httpStatus.NOT_FOUND, "Car does not exist");
  }

  if (car.ownerId !== user?.id && user?.role !== Role.ADMIN) {
    throw new AppError(httpStatus.FORBIDDEN, "Access denied");
  }

  const { images, dltCar, ...payload } = carData;

  const updatedCar = await prisma.car.update({
    where: { id: carId },
    data: {
      ...payload,

      ...(images?.length && {
        pictures: {
          create: images,
        },
      }),

      ...(dltCar?.length && {
        pictures: {
          deleteMany: {
            id: {
              in: dltCar.map((item) => item.carId),
            },
          },
        },
      }),
    },
  });

  return updatedCar;
};

const deleteCarById = async (carId: string, user : {id : string, role : string}): Promise<Car | null> => {
  //check car exist
  const car = await prisma.car.findFirst({ where: { id: carId } });
  if (!car) {
    throw new AppError(httpStatus.NOT_FOUND, "Car does not exist")
  }

  //check the car owner
  if (car?.ownerId !== user?.id && user?.role !== Role.ADMIN) {
    throw new AppError(httpStatus.BAD_REQUEST, "Access denied")
  }

  const deletedCar = await prisma.car.delete({
    where: {
      id: carId,
    },
  });

  return deletedCar;
}

export const carService = {
  addNewCar,
  getCarById,
  updateCarById,
  deleteCarById,
  getCars
};