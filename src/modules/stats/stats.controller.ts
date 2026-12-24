import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { statsService } from './stats.service';

const getAdminStats = catchAsync(async (_req, res) => {
  const result = await statsService.getAdminStats();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Stats fetched successfully',
    data: result,
  });
});

export const statsController = { getAdminStats };
