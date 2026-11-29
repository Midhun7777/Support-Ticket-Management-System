import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { makeTestApp, registerUser } from './helpers';

const VALID_TICKET = { title: 'Cannot reset password', description: 'The reset link does not work', category: 'technical', priority: 'high' };

describe('Ticket management (user)', () => {
  it('creates a ticket with defaults', async () => {
    const { app } = await makeTestApp();
    const { token } = await registerUser(app);
    const res = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Printer broken', description: 'No paper output' });
    expect(res.status).toBe(201);
    expect(res.body.data.category).toBe('general');
    expect(res.body.data.priority).toBe('medium');
    expect(res.body.data.status).toBe('open');
    expect(res.body.data.createdBy).toBeTruthy();
  });

  it('rejects invalid ticket payloads', async () => {
    const { app } = await makeTestApp();
    const { token } = await registerUser(app);
    const res = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'x', description: '', category: 'nope', priority: 'extreme' });
    expect(res.status).toBe(422);
  });

  it('lists only my own tickets', async () => {
    const { app } = await makeTestApp();
    const a = await registerUser(app, { email: 'a@example.com' });
    const b = await registerUser(app, { email: 'b@example.com' });

    await request(app).post('/api/tickets').set('Authorization', `Bearer ${a.token}`).send(VALID_TICKET);
    await request(app).post('/api/tickets').set('Authorization', `Bearer ${b.token}`).send(VALID_TICKET);

    const res = await request(app).get('/api/tickets').set('Authorization', `Bearer ${a.token}`);
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(1);
    expect(res.body.data.every((t: { createdBy: string }) => t.createdBy === a.id)).toBe(true);
  });

  it('views own ticket detail', async () => {
    const { app } = await makeTestApp();
    const { token } = await registerUser(app);
    const created = await request(app).post('/api/tickets').set('Authorization', `Bearer ${token}`).send(VALID_TICKET);
    const id = created.body.data.id;
    const res = await request(app).get(`/api/tickets/${id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(id);
    expect(res.body.data.commentCount).toBe(0);
  });

  it('forbids viewing another user\'s ticket', async () => {
    const { app } = await makeTestApp();
    const a = await registerUser(app, { email: 'a@example.com' });
    const b = await registerUser(app, { email: 'b@example.com' });
    const created = await request(app).post('/api/tickets').set('Authorization', `Bearer ${a.token}`).send(VALID_TICKET);
    const res = await request(app).get(`/api/tickets/${created.body.data.id}`).set('Authorization', `Bearer ${b.token}`);
    expect(res.status).toBe(403);
  });

  it('returns 404 for unknown ticket', async () => {
    const { app } = await makeTestApp();
    const { token } = await registerUser(app);
    const res = await request(app)
      .get('/api/tickets/00000000-0000-0000-0000-000000000000')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(404);
  });

  it('edits own ticket', async () => {
    const { app } = await makeTestApp();
    const { token } = await registerUser(app);
    const created = await request(app).post('/api/tickets').set('Authorization', `Bearer ${token}`).send(VALID_TICKET);
    const id = created.body.data.id;
    const res = await request(app)
      .patch(`/api/tickets/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Updated title', priority: 'urgent' });
    expect(res.status).toBe(200);
    expect(res.body.data.title).toBe('Updated title');
    expect(res.body.data.priority).toBe('urgent');
  });

  it('forbids editing another user\'s ticket', async () => {
    const { app } = await makeTestApp();
    const a = await registerUser(app, { email: 'a@example.com' });
    const b = await registerUser(app, { email: 'b@example.com' });
    const created = await request(app).post('/api/tickets').set('Authorization', `Bearer ${a.token}`).send(VALID_TICKET);
    const res = await request(app).patch(`/api/tickets/${created.body.data.id}`).set('Authorization', `Bearer ${b.token}`).send({ title: 'hijack' });
    expect(res.status).toBe(403);
  });

  it('deletes own ticket', async () => {
    const { app } = await makeTestApp();
    const { token } = await registerUser(app);
    const created = await request(app).post('/api/tickets').set('Authorization', `Bearer ${token}`).send(VALID_TICKET);
    const id = created.body.data.id;
    const del = await request(app).delete(`/api/tickets/${id}`).set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(200);
    const after = await request(app).get(`/api/tickets/${id}`).set('Authorization', `Bearer ${token}`);
    expect(after.status).toBe(404);
  });

  it('forbids deleting another user\'s ticket', async () => {
    const { app } = await makeTestApp();
    const a = await registerUser(app, { email: 'a@example.com' });
    const b = await registerUser(app, { email: 'b@example.com' });
    const created = await request(app).post('/api/tickets').set('Authorization', `Bearer ${a.token}`).send(VALID_TICKET);
    const res = await request(app).delete(`/api/tickets/${created.body.data.id}`).set('Authorization', `Bearer ${b.token}`);
    expect(res.status).toBe(403);
  });

  it('supports search + pagination', async () => {
    const { app } = await makeTestApp();
    const { token } = await registerUser(app);
    for (let i = 0; i < 5; i++) {
      await request(app).post('/api/tickets').set('Authorization', `Bearer ${token}`).send({ title: `Issue number ${i}`, description: 'something about billing', category: 'billing' });
    }
    const page1 = await request(app).get('/api/tickets?limit=2&page=1&sortBy=title&sortOrder=asc').set('Authorization', `Bearer ${token}`);
    expect(page1.body.pagination.total).toBe(5);
    expect(page1.body.data.length).toBe(2);
    expect(page1.body.pagination.totalPages).toBe(3);
    expect(page1.body.pagination.hasNext).toBe(true);

    const search = await request(app).get('/api/tickets?q=number 3').set('Authorization', `Bearer ${token}`);
    expect(search.body.pagination.total).toBe(1);

    const filtered = await request(app).get('/api/tickets?category=billing').set('Authorization', `Bearer ${token}`);
    expect(filtered.body.pagination.total).toBe(5);
  });
});

describe('regular users cannot access admin features', () => {
  it('forbids admin routes for users', async () => {
    const { app } = await makeTestApp();
    const { token } = await registerUser(app);
    expect((await request(app).get('/api/admin/tickets').set('Authorization', `Bearer ${token}`)).status).toBe(403);
    expect((await request(app).get('/api/admin/stats').set('Authorization', `Bearer ${token}`)).status).toBe(403);
  });

  it('forbids status change for non-admin', async () => {
    const { app } = await makeTestApp();
    const { token } = await registerUser(app);
    const created = await request(app).post('/api/tickets').set('Authorization', `Bearer ${token}`).send(VALID_TICKET);
    const res = await request(app)
      .patch(`/api/admin/tickets/${created.body.data.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'resolved' });
    expect(res.status).toBe(403);
  });
});
