import httpStatus from 'http-status';
import { BookingStatus, Prisma } from '../../../generated/prisma/client';
import { Role } from '../../../generated/prisma/enums';
import AppError from '../../error/AppError';
import { paginationHelper, TPaginationOptions } from '../../helper/pagination.helper';
import pick from '../../shared/pick';
import prisma from '../../shared/prisma';
import { deleteLocalUpload, toStoredFile } from '../../utils/localUpload';

/** Never include the whole `auth` relation: it holds the password hash */
const publicUser = {
  picture: { select: { url: true, key: true } },
  auth: { select: { role: true, isActive: true, isVerified: true, isSocial: true, lastLoginAt: true } },
} satisfies Prisma.UserInclude;

const EDITABLE_FIELDS = ['name', 'phone', 'whatsapp', 'address'];

const getUserById = async (id: string) => {
  const user = await prisma.user.findUnique({ where: { id }, include: publicUser });
  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found');
  }
  return user;
};

const updateProfile = async (
  userId: string,
  payload: Record<string, unknown>,
  file?: Express.Multer.File,
) => {
  const data: Prisma.UserUpdateInput = {};

  for (const [field, value] of Object.entries(pick(payload, EDITABLE_FIELDS))) {
    // an empty value clears the field
    Object.assign(data, { [field]: value === '' ? null : value });
  }

  if (Object.keys(data).length === 0 && !file) {
    throw new AppError(httpStatus.BAD_REQUEST, 'No valid field found');
  }

  const oldPicture = file && (await prisma.profilePicture.findUnique({ where: { userId } }));

  if (file) {
    const picture = toStoredFile(file);
    data.picture = { upsert: { update: picture, create: picture } };
  }

  const result = await prisma.user.update({ where: { id: userId }, data, include: publicUser });

  if (oldPicture) {
    // Google pictures have an empty key: nothing to delete
    await deleteLocalUpload(oldPicture.key);
  }

  return result;
};

const allUsers = async (
  query: { searchTerm?: unknown; role?: unknown },
  options: TPaginationOptions,
) => {
  const { limit, skip, page, sortBy, sortOrder } = paginationHelper.calculatePagination(options, [
    'createdAt', 'name', 'email',
  ]);

  // admins are not listed: they cannot be blocked, switched or deleted
  const where: Prisma.UserWhereInput = { auth: { role: { not: Role.ADMIN } } };

  if (typeof query.searchTerm === 'string' && query.searchTerm) {
    const contains = { contains: query.searchTerm, mode: 'insensitive' as const };
    where.OR = [{ name: contains }, { email: contains }, { phone: contains }];
  }
  if (query.role === Role.CUSTOMER || query.role === Role.OWNER) {
    where.auth = { role: query.role };
  }

  const [data, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take: limit,
      orderBy: { [sortBy]: sortOrder },
      include: publicUser,
    }),
    prisma.user.count({ where }),
  ]);

  return { data, meta: paginationHelper.generatePaginationMeta({ page, limit, total }) };
};

/** Block / unblock. Admin accounts can not be changed here. */
const updateStatus = async (id: string, isActive: boolean) =>
  prisma.user.update({
    where: { id, auth: { role: { not: Role.ADMIN } } },
    data: { auth: { update: { isActive } } },
    include: publicUser,
  });

/**
 * Switch an account between CUSTOMER and OWNER. Admin accounts can not be changed. Refused when
 * the old role still has work only that role can reach:
 * - an owner with cars: nobody could manage them, yet they stay listed and bookable
 * - a customer with pending or confirmed bookings: they could no longer see or pay for them
 */
const updateRole = async (id: string, role: typeof Role.CUSTOMER | typeof Role.OWNER) =>
  prisma.$transaction(async (tx) => {
    const account = await tx.auth.findUnique({ where: { userId: id }, select: { role: true } });

    if (!account) {
      throw new AppError(httpStatus.NOT_FOUND, 'User not found');
    }
    if (account.role === Role.ADMIN) {
      throw new AppError(httpStatus.FORBIDDEN, 'The role of an admin can not be changed');
    }
    if (account.role === role) {
      throw new AppError(httpStatus.BAD_REQUEST, `This user is already ${role.toLowerCase()}`);
    }

    if (account.role === Role.OWNER) {
      const cars = await tx.car.count({ where: { ownerId: id } });
      if (cars > 0) {
        throw new AppError(httpStatus.CONFLICT, `This owner has ${cars} car(s). Delete them before making the account a customer`);
      }
    } else {
      const open = await tx.booking.count({
        where: { customerId: id, status: { in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] } },
      });
      if (open > 0) {
        throw new AppError(httpStatus.CONFLICT, `This customer has ${open} open booking(s). They must be completed or canceled first`);
      }
    }

    return tx.user.update({ where: { id }, data: { auth: { update: { role } } }, include: publicUser });
  });

/** Admin accounts can not be deleted */
const deleteUser = async (id: string) => {
  const user = await prisma.user.delete({
    where: { id, auth: { role: { not: Role.ADMIN } } },
    include: { picture: true },
  });

  if (user.picture) {
    await deleteLocalUpload(user.picture.key);
  }
};

export const userService = { getUserById, updateProfile, allUsers, updateStatus, updateRole, deleteUser };
