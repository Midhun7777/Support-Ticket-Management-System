import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { makeTestApp, VALID_PASSWORD } from './helpers';

describe('Authentication', () => {
  it('registers a new user and returns a JWT', async () => {
    const { app } = await makeTestApp();
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Alice', email: 'Alice@Example.com', password: VALID_PASSWORD });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe('alice@example.com'); // normalised
    expect(res.body.data.user.role).toBe('user');
    expect(res.body.data.user.passwordHash).toBeUndefined(); // never expose
    expect(typeof res.body.data.token).toBe('string');
  });

  it('rejects registration with weak password', async () => {
    const { app } = await makeTestApp();
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Alice', email: 'a@example.com', password: 'short' });
    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('UNPROCESSABLE_ENTITY');
  });

  it('rejects registration with invalid email', async () => {
    const { app } = await makeTestApp();
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Alice', email: 'not-an-email', password: VALID_PASSWORD });
    expect(res.status).toBe(422);
  });

  it('rejects duplicate email', async () => {
    const { app } = await makeTestApp();
    const payload = { name: 'Alice', email: 'dup@example.com', password: VALID_PASSWORD };
    await request(app).post('/api/auth/register').send(payload);
    const res = await request(app).post('/api/auth/register').send(payload);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('logs in with correct credentials', async () => {
    const { app } = await makeTestApp();
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Bob', email: 'bob@example.com', password: VALID_PASSWORD });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'bob@example.com', password: VALID_PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toBeTruthy();
  });

  it('rejects login with wrong password', async () => {
    const { app } = await makeTestApp();
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Bob', email: 'bob@example.com', password: VALID_PASSWORD });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'bob@example.com', password: 'WrongPassword1' });
    expect(res.status).toBe(401);
  });

  it('does not reveal whether an email exists', async () => {
    const { app } = await makeTestApp();
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: VALID_PASSWORD });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid email or password');
  });

  it('GET /me returns current user with valid token', async () => {
    const { app } = await makeTestApp();
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Carol', email: 'carol@example.com', password: VALID_PASSWORD });
    const token = reg.body.data.token;
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe('carol@example.com');
  });

  it('rejects protected routes without a token', async () => {
    const { app } = await makeTestApp();
    const res = await request(app).get('/api/tickets');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects protected routes with an invalid token', async () => {
    const { app } = await makeTestApp();
    const res = await request(app).get('/api/tickets').set('Authorization', 'Bearer not.a.real.token');
    expect(res.status).toBe(401);
  });
});
