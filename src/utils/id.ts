import { randomUUID } from 'node:crypto';

/** Generate a RFC-4122 v4 UUID for use as a primary key. */
export function newId(): string {
  return randomUUID();
}
