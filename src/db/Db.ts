/** Minimal database interface satisfied by `pg.Pool`, `pg.PoolClient`, pg-mem, etc. */
export interface QueryResult {
  rows: Array<Record<string, unknown>>;
  rowCount: number | null;
}

export interface Db {
  query(text: string, params?: unknown[]): Promise<QueryResult>;
}
