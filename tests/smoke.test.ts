import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { makeTestApp, VALID_PASSWORD } from './helpers';

describe('smoke', () => {
  it('boots and serves health', async () => {
    const { app } = await makeTestApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('register + login + create ticket + list', async () => {
    const { app } = await makeTestApp();

    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Alice', email: 'alice@example.com', password: VALID_PASSWORD });
    expect(reg.status).toBe(201);
    const token = reg.body.data.token as string;
    expect(token).toBeTruthy();

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: VALID_PASSWORD });
    expect(login.status).toBe(200);

    const created = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Cannot login', description: 'Help me please', category: 'technical', priority: 'high' });
    expect(created.status).toBe(201);
    expect(created.body.data.title).toBe('Cannot login');

    const list = await request(app).get('/api/tickets').set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBe(1);
    expect(list.body.pagination.total).toBe(1);
  });
});
