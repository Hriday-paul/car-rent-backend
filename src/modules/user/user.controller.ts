import httpStatus from 'http-status';
import { PaginateOptions } from '../../helper/pagination.helper';
import pick from '../../shared/pick';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { authService } from '../auth/auth.service';
import { userService } from './user.service';

const getMyProfile = catchAsync(async (req, res) => {
  const result = await userService.getUserById(req.user.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Profile fetched successfully',
    data: result,
  });
});

const updateMyProfile = catchAsync(async (req, res) => {
  const result = await userService.updateProfile(req.user.id, req.body, req.file);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Profile updated successfully',
    data: result,
  });
});

const deleteMyAccount = catchAsync(async (req, res) => {
  await userService.deleteUser(req.user.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Your account deleted successfully',
  });
});

const allUsers = catchAsync(async (req, res) => {
  const { data, meta } = await userService.allUsers(
    pick(req.query, ['searchTerm', 'role']),
    pick(req.query, PaginateOptions),
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Users retrieved successfully',
    data,
    meta,
  });
});

const userDetails = catchAsync(async (req, res) => {
  const result = await userService.getUserById(req.params.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'User details retrieved successfully',
    data: result,
  });
});

const updateUserStatus = catchAsync(async (req, res) => {
  const result = await userService.updateStatus(req.params.id, req.body.status);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Status updated successfully',
    data: result,
  });
});

const updateUserRole = catchAsync(async (req, res) => {
  const result = await userService.updateRole(req.params.id, req.body.role);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Role updated successfully',
    data: result,
  });
});

const deleteUser = catchAsync(async (req, res) => {
  await userService.deleteUser(req.params.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'User account deleted successfully',
  });
});

export const userController = {
  getMyProfile,
  updateMyProfile,
  deleteMyAccount,
  allUsers,
  userDetails,
  updateUserStatus,
  updateUserRole,
  deleteUser,
};
