export const PaginateOptions = ['limit', 'page', 'sortOrder', 'sortBy'];

const MAX_LIMIT = 100;

export type TPaginationOptions = {
  limit?: unknown;
  page?: unknown;
  sortOrder?: unknown;
  sortBy?: unknown;
};

/** `sortableFields` is an allow-list: anything else falls back to `createdAt`. */
const calculatePagination = (
  options: TPaginationOptions,
  sortableFields: string[] = ['createdAt'],
) => {
  const page = Math.max(1, Math.floor(Number(options.page)) || 1);
  const limit = Math.min(MAX_LIMIT, Math.max(1, Math.floor(Number(options.limit)) || 10));
  const sortBy = sortableFields.includes(options.sortBy as string)
    ? (options.sortBy as string)
    : 'createdAt';
  const sortOrder: 'asc' | 'desc' = options.sortOrder === 'asc' ? 'asc' : 'desc';

  return { page, limit, skip: (page - 1) * limit, sortBy, sortOrder };
};

const generatePaginationMeta = ({ page, limit, total }: { page: number; limit: number; total: number }) => ({
  page,
  limit,
  total,
  totalPage: Math.max(1, Math.ceil(total / limit)),
});

export const paginationHelper = { calculatePagination, generatePaginationMeta };
