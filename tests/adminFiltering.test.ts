import { describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createAdmin, makeTestApp, registerUser } from './helpers';
import type { PostgresRepository } from '../src/repositories/PostgresRepository';

let app: Express;
let repo: PostgresRepository;
let adminTok: string;
let userAId: string;
let userBId: string;

async function seed() {
  const made = await makeTestApp();
  app = made.app; repo = made.repo;
  const userA = await registerUser(app, { email: 'a@example.com', name: 'Alice' });
  const userB = await registerUser(app, { email: 'b@example.com', name: 'Bob' });
  userAId = userA.id; userBId = userB.id;
  const admin = await createAdmin(app, repo);
  adminTok = admin.token;

  // user A tickets
  await mk(userA.token, { title: 'Login broken', description: 'Cannot reset password', category: 'account', priority: 'urgent' });
  await mk(userA.token, { title: 'Billing question', description: 'Invoice wrong amount', category: 'billing', priority: 'high' });
  await mk(userA.token, { title: 'Feature idea', description: 'Add dark mode please', category: 'feature_request', priority: 'low' });
  // user B tickets
  await mk(userB.token, { title: 'App crashes', description: 'Stack trace on startup', category: 'technical', priority: 'high' });
  await mk(userB.token, { title: 'Billing refund', description: 'Need a refund', category: 'billing', priority: 'medium' });
}

async function mk(token: string, body: Record<string, unknown>) {
  const res = await request(app).post('/api/tickets').set('Authorization', `Bearer ${token}`).send(body);
  return res.body.data.id as string;
}

function admin(query = '') {
  return request(app).get(`/api/admin/tickets${query}`).set('Authorization', `Bearer ${adminTok}`);
}

describe('Admin filtering (comprehensive)', () => {
  it('seeds', async () => { await seed(); expect(true).toBe(true); });

  it('lists all tickets', async () => {
    const res = await admin();
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(5);
  });

  it('filters by status', async () => {
    const res = await admin('?status=open');
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(5);
    expect(res.body.data.every((t: any) => t.status === 'open')).toBe(true);
  });

  it('filters by priority', async () => {
    expect((await admin('?priority=high')).body.pagination.total).toBe(2);
    expect((await admin('?priority=urgent')).body.pagination.total).toBe(1);
    expect((await admin('?priority=low')).body.pagination.total).toBe(1);
    expect((await admin('?priority=medium')).body.pagination.total).toBe(1);
  });

  it('filters by category', async () => {
    expect((await admin('?category=billing')).body.pagination.total).toBe(2);
    expect((await admin('?category=account')).body.pagination.total).toBe(1);
    expect((await admin('?category=technical')).body.pagination.total).toBe(1);
    expect((await admin('?category=feature_request')).body.pagination.total).toBe(1);
  });

  it('combines filters (AND)', async () => {
    const res = await admin('?category=billing&priority=high');
    expect(res.body.pagination.total).toBe(1);
    expect(res.body.data[0].title).toBe('Billing question');
  });

  it('filters by createdBy', async () => {
    expect((await admin(`?createdBy=${userAId}`)).body.pagination.total).toBe(3);
    expect((await admin(`?createdBy=${userBId}`)).body.pagination.total).toBe(2);
  });

  it('searches title + description', async () => {
    expect((await admin('?search=billing')).body.pagination.total).toBe(2);
    expect((await admin('?search=password')).body.pagination.total).toBe(1);
    expect((await admin('?q=refund')).body.pagination.total).toBe(1);
    expect((await admin('?search=BILLING')).body.pagination.total).toBe(2); // case-insensitive
  });

  it('search combined with filter', async () => {
    const res = await admin('?search=billing&category=billing');
    expect(res.body.pagination.total).toBe(2);
  });

  it('sorting by priority', async () => {
    const desc = await admin('?sortBy=priority&sortOrder=desc&limit=100');
    const order = desc.body.data.map((t: any) => t.priority);
    // urgent first in desc
    expect(order[0]).toBe('urgent');
    const asc = await admin('?sortBy=priority&sortOrder=asc&limit=100');
    expect(asc.body.data[0].priority).toBe('low');
  });

  it('sorting by title', async () => {
    const res = await admin('?sortBy=title&sortOrder=asc&limit=100');
    const titles = res.body.data.map((t: any) => t.title.toLowerCase());
    const sorted = [...titles].sort();
    expect(titles).toEqual(sorted);
  });

  it('pagination preserves filtering', async () => {
    const p1 = await admin('?category=billing&limit=1&page=1');
    const p2 = await admin('?category=billing&limit=1&page=2');
    expect(p1.body.pagination.total).toBe(2);
    expect(p1.body.pagination.totalPages).toBe(2);
    expect(p1.body.data[0].id).not.toBe(p2.body.data[0].id);
    expect(p1.body.pagination.hasNext).toBe(true);
    expect(p2.body.pagination.hasPrev).toBe(true);
  });

  it('limit=100 works', async () => {
    const res = await admin('?limit=100');
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(5);
  });

  it('empty filter values do not error', async () => {
    const res = await admin('?status=&priority=&category=&search=&createdBy=');
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(5);
  });

  it('invalid enum filter returns 422 with details', async () => {
    const res = await admin('?status=bogus');
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('UNPROCESSABLE_ENTITY');
    expect(Array.isArray(res.body.error.details)).toBe(true);
  });

  it('limit over 100 returns 422', async () => {
    const res = await admin('?limit=101');
    expect(res.status).toBe(422);
  });

  it('filters by status AND priority AND category AND search together', async () => {
    const res = await admin('?status=open&priority=high&category=billing&search=billing');
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(1);
  });
});

// reset shared state before each describe run
describe('admin filtering isolated', () => { it('noop', () => {}); });
