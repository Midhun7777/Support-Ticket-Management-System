import type { Pagination } from '../types';

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Parse `page`/`limit` from a query object with safe bounds. */
export function parsePagination(query: Record<string, unknown>, defaults: Pagination = { page: 1, limit: 20 }): Pagination {
  return {
    page: clampInt(query.page, defaults.page, 1, Number.MAX_SAFE_INTEGER),
    limit: clampInt(query.limit, defaults.limit, 1, 100),
  };
}
