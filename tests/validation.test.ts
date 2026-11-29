import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createAdmin, makeTestApp, registerUser } from './helpers';

const VALID_PASSWORD = 'Password123';
const VALID_TICKET = { title: 'Valid title', description: 'Valid description' };

describe('Validation correctness', () => {
  it('has consistent error shape', async () => {
    const { app } = await makeTestApp();
    const res = await request(app).post('/api/auth/register').send({});
    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('UNPROCESSABLE_ENTITY');
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.details[0]).toHaveProperty('field');
    expect(res.body.error.details[0]).toHaveProperty('message');
  });

  describe('Auth', () => {
    it('rejects missing/invalid fields', async () => {
      const { app } = await makeTestApp();
      expect((await request(app).post('/api/auth/register').send({ name: 'A', email: 'nope', password: VALID_PASSWORD })).status).toBe(422); // invalid email
      expect((await request(app).post('/api/auth/register').send({ name: 'A', email: 'a@x.com', password: 'short' })).status).toBe(422);
    });

    it('enforces password complexity', async () => {
      const { app } = await makeTestApp();
      const base = { name: 'A', email: 'a@x.com' };
      expect((await request(app).post('/api/auth/register').send({ ...base, password: 'alllower1' })).status).toBe(422); // no uppercase
      expect((await request(app).post('/api/auth/register').send({ ...base, password: 'ALLUPPER1' })).status).toBe(422); // no lowercase
      expect((await request(app).post('/api/auth/register').send({ ...base, password: 'NoNumberAa' })).status).toBe(422); // no digit
      expect((await request(app).post('/api/auth/register').send({ ...base, password: VALID_PASSWORD })).status).toBe(201);
    });

    it('does not allow self-assigning admin role', async () => {
      const { app } = await makeTestApp();
      const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'a@x.com', password: VALID_PASSWORD, role: 'admin' });
      expect(res.status).toBe(201);
      expect(res.body.data.user.role).toBe('user'); // role stripped, forced to user
    });

    it('login requires email + password', async () => {
      const { app } = await makeTestApp();
      expect((await request(app).post('/api/auth/login').send({ email: 'a@x.com' })).status).toBe(422);
      expect((await request(app).post('/api/auth/login').send({ password: 'x' })).status).toBe(422);
      expect((await request(app).post('/api/auth/login').send({ email: 'bad', password: 'x' })).status).toBe(422);
    });
  });

  describe('Tickets', () => {
    it('create requires title(min3) + description', async () => {
      const { app } = await makeTestApp();
      const user = await registerUser(app);
      const auth = `Bearer ${user.token}`;
      expect((await request(app).post('/api/tickets').set('Authorization', auth).send({ description: 'x' })).status).toBe(422);
      expect((await request(app).post('/api/tickets').set('Authorization', auth).send({ title: 'x' })).status).toBe(422); // no description
      expect((await request(app).post('/api/tickets').set('Authorization', auth).send({ title: 'ab', description: 'x' })).status).toBe(422); // title min3
      expect((await request(app).post('/api/tickets').set('Authorization', auth).send({ title: '   ', description: 'x' })).status).toBe(422); // trimmed empty
      expect((await request(app).post('/api/tickets').set('Authorization', auth).send({ title: 'ok title', description: '' })).status).toBe(422);
    });

    it('rejects invalid category/priority', async () => {
      const { app } = await makeTestApp();
      const user = await registerUser(app);
      const auth = `Bearer ${user.token}`;
      expect((await request(app).post('/api/tickets').set('Authorization', auth).send({ ...VALID_TICKET, category: 'nope' })).status).toBe(422);
      expect((await request(app).post('/api/tickets').set('Authorization', auth).send({ ...VALID_TICKET, priority: 'extreme' })).status).toBe(422);
    });

    it('applies defaults for category/priority', async () => {
      const { app } = await makeTestApp();
      const user = await registerUser(app);
      const res = await request(app).post('/api/tickets').set('Authorization', `Bearer ${user.token}`).send(VALID_TICKET);
      expect(res.status).toBe(201);
      expect(res.body.data.category).toBe('general');
      expect(res.body.data.priority).toBe('medium');
      expect(res.body.data.status).toBe('open');
    });

    it('user cannot set status on create or edit', async () => {
      const { app } = await makeTestApp();
      const user = await registerUser(app);
      const auth = `Bearer ${user.token}`;
      const created = await request(app).post('/api/tickets').set('Authorization', auth).send({ ...VALID_TICKET, status: 'resolved' });
      expect(created.body.data.status).toBe('open'); // unknown key stripped
      const id = created.body.data.id;
      const edit = await request(app).patch(`/api/tickets/${id}`).set('Authorization', auth).send({ status: 'closed', title: 'new title here' });
      expect(edit.status).toBe(200);
      expect(edit.body.data.title).toBe('new title here');
      expect(edit.body.data.status).toBe('open'); // user cannot change status
    });

    it('rejects empty edit patch', async () => {
      const { app } = await makeTestApp();
      const user = await registerUser(app);
      const auth = `Bearer ${user.token}`;
      const created = await request(app).post('/api/tickets').set('Authorization', auth).send(VALID_TICKET);
      const res = await request(app).patch(`/api/tickets/${created.body.data.id}`).set('Authorization', auth).send({});
      expect(res.status).toBe(422);
    });
  });

  describe('Admin update', () => {
    it('rejects invalid status/priority/assignedTo', async () => {
      const { app, repo } = await makeTestApp();
      const user = await registerUser(app);
      const admin = await createAdmin(app, repo);
      const created = await request(app).post('/api/tickets').set('Authorization', `Bearer ${user.token}`).send(VALID_TICKET);
      const id = created.body.data.id;
      const auth = `Bearer ${admin.token}`;
      expect((await request(app).patch(`/api/admin/tickets/${id}`).set('Authorization', auth).send({ status: 'nope' })).status).toBe(422);
      expect((await request(app).patch(`/api/admin/tickets/${id}`).set('Authorization', auth).send({ priority: 'nope' })).status).toBe(422);
      expect((await request(app).patch(`/api/admin/tickets/${id}`).set('Authorization', auth).send({ assignedTo: 'not-a-uuid' })).status).toBe(422);
      expect((await request(app).patch(`/api/admin/tickets/${id}`).set('Authorization', auth).send({})).status).toBe(422); // empty patch
      expect((await request(app).patch(`/api/admin/tickets/${id}`).set('Authorization', auth).send({ status: 'resolved' })).status).toBe(200);
    });

    it('rejects assignedTo a nonexistent user', async () => {
      const { app, repo } = await makeTestApp();
      const user = await registerUser(app);
      const admin = await createAdmin(app, repo);
      const created = await request(app).post('/api/tickets').set('Authorization', `Bearer ${user.token}`).send(VALID_TICKET);
      const res = await request(app).patch(`/api/admin/tickets/${created.body.data.id}`).set('Authorization', `Bearer ${admin.token}`).send({ assignedTo: '00000000-0000-0000-0000-000000000000' });
      expect(res.status).toBe(400);
    });
  });

  describe('Comments', () => {
    it('requires non-empty body within limits', async () => {
      const { app } = await makeTestApp();
      const user = await registerUser(app);
      const auth = `Bearer ${user.token}`;
      const created = await request(app).post('/api/tickets').set('Authorization', auth).send(VALID_TICKET);
      const id = created.body.data.id;
      expect((await request(app).post(`/api/tickets/${id}/comments`).set('Authorization', auth).send({ body: '' })).status).toBe(422);
      expect((await request(app).post(`/api/tickets/${id}/comments`).set('Authorization', auth).send({ body: '   ' })).status).toBe(422);
      expect((await request(app).post(`/api/tickets/${id}/comments`).set('Authorization', auth).send({})).status).toBe(422);
      expect((await request(app).post(`/api/tickets/${id}/comments`).set('Authorization', auth).send({ body: 'x'.repeat(2001) })).status).toBe(422);
      expect((await request(app).post(`/api/tickets/${id}/comments`).set('Authorization', auth).send({ body: 'ok' })).status).toBe(201);
    });
  });
});
