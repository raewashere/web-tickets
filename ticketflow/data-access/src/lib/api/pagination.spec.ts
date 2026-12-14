import {
  API_VERSION,
  buildPaginatedResult,
  normalizePagination,
} from './pagination';

describe('API Pagination & Versioning Utilities', () => {
  it('exports canonical v1 API version', () => {
    expect(API_VERSION).toBe('v1');
  });

  it('normalizes invalid, negative, and oversized pagination bounds safely', () => {
    expect(normalizePagination({ page: -3, pageSize: 9999 }, 25, 100)).toEqual({
      page: 1,
      pageSize: 100,
      from: 0,
      to: 99,
    });

    expect(normalizePagination({ page: 3, pageSize: 20 }, 25, 100)).toEqual({
      page: 3,
      pageSize: 20,
      from: 40,
      to: 59,
    });
  });

  it('builds accurate PaginatedResult metadata', () => {
    const res = buildPaginatedResult(['a', 'b'], 55, 2, 25);
    expect(res).toEqual({
      items: ['a', 'b'],
      total: 55,
      page: 2,
      pageSize: 25,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    });

    const lastPage = buildPaginatedResult(['z'], 55, 3, 25);
    expect(lastPage.hasNextPage).toBe(false);
    expect(lastPage.hasPreviousPage).toBe(true);
  });
});
