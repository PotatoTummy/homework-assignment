import { badInput } from '../services/errors.js';

export interface PaginationInput {
  page?: number | null;
  pageSize?: number | null;
}

export interface NormalizedPagination {
  page: number;
  pageSize: number;
  offset: number;
}

export interface PageResult<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export function normalizePagination(
  input: PaginationInput,
  defaultPageSize = 10,
  maxPageSize = 50,
): NormalizedPagination {
  const page = input.page ?? 1;
  const pageSize = input.pageSize ?? defaultPageSize;

  if (!Number.isInteger(page) || page < 1) {
    throw badInput('page must be a positive integer');
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > maxPageSize) {
    throw badInput(`pageSize must be an integer between 1 and ${maxPageSize}`);
  }

  return {
    page,
    pageSize,
    offset: (page - 1) * pageSize,
  };
}

export function buildPage<T>(
  items: T[],
  totalCount: number,
  pagination: NormalizedPagination,
): PageResult<T> {
  const totalPages = totalCount === 0 ? 1 : Math.ceil(totalCount / pagination.pageSize);
  return {
    items,
    totalCount,
    page: pagination.page,
    pageSize: pagination.pageSize,
    totalPages,
    hasNextPage: pagination.page * pagination.pageSize < totalCount,
    hasPreviousPage: pagination.page > 1,
  };
}
