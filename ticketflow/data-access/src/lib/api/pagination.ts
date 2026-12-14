// Standardized pagination and API versioning helpers for frontend services
// querying Supabase REST APIs and Edge Functions.

export const API_VERSION = 'v1';

export interface PaginationParams {
  page?: number;
  pageSize?: number;
  maxPageSize?: number;
}

export interface NormalizedPagination {
  page: number;
  pageSize: number;
  from: number;
  to: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/**
 * Clamps page and pageSize to safe bounds and calculates inclusive Supabase `.range(from, to)` offsets.
 */
export function normalizePagination(
  params: PaginationParams = {},
  defaultPageSize = 50,
  defaultMaxPageSize = 200,
): NormalizedPagination {
  const maxPageSize = Math.max(1, params.maxPageSize ?? defaultMaxPageSize);
  const rawPage = Number(params.page);
  const rawSize = Number(params.pageSize);

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const pageSize =
    Number.isFinite(rawSize) && rawSize >= 1
      ? Math.min(Math.floor(rawSize), maxPageSize)
      : Math.min(defaultPageSize, maxPageSize);

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  return { page, pageSize, from, to };
}

/**
 * Builds a consistent paginated response envelope with navigation flags.
 */
export function buildPaginatedResult<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number,
): PaginatedResult<T> {
  const safeTotal = Math.max(0, total);
  const totalPages = Math.max(1, Math.ceil(safeTotal / pageSize));
  return {
    items,
    total: safeTotal,
    page,
    pageSize,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
}
