import httpStatus from 'http-status';

import { Car } from "../../../generated/prisma/client";
import AppError from "../../error/AppError";
import prisma from "../../shared/prisma";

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
  userId: string
): Promise<Car | null> => {

  // Check car existence and ownership
  const car = await prisma.car.findUnique({
    where: { id: carId },
  });

  if (!car) {
    throw new AppError(httpStatus.NOT_FOUND, "Car does not exist");
  }

  if (car.ownerId !== userId) {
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

const deleteCarById = async (carId: string, userId: string): Promise<Car | null> => {
  //check car exist
  const car = await prisma.car.findFirst({ where: { id: carId } });
  if (!car) {
    throw new AppError(httpStatus.NOT_FOUND, "Car does not exist")
  }

  //check the car owner
  if (car?.ownerId !== userId) {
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
};