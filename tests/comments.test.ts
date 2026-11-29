import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createAdmin, makeTestApp, registerUser } from './helpers';

const TICKET = { title: 'Help needed', description: 'Something is wrong', category: 'technical', priority: 'medium' };

async function makeTicket(app: any, token: string) {
  const res = await request(app).post('/api/tickets').set('Authorization', `Bearer ${token}`).send(TICKET);
  return res.body.data.id as string;
}

describe('Comments', () => {
  it('user can add a comment to own ticket', async () => {
    const { app } = await makeTestApp();
    const user = await registerUser(app);
    const id = await makeTicket(app, user.token);
    const res = await request(app).post(`/api/tickets/${id}/comments`).set('Authorization', `Bearer ${user.token}`).send({ body: 'Adding context' });
    expect(res.status).toBe(201);
    expect(res.body.data.ticketId).toBe(id);
    expect(res.body.data.authorId).toBe(user.id);
    expect(res.body.data.authorRole).toBe('user');
    expect(res.body.data.body).toBe('Adding context');
  });

  it('rejects empty comment body', async () => {
    const { app } = await makeTestApp();
    const user = await registerUser(app);
    const id = await makeTicket(app, user.token);
    const res = await request(app).post(`/api/tickets/${id}/comments`).set('Authorization', `Bearer ${user.token}`).send({ body: '   ' });
    expect(res.status).toBe(422);
  });

  it('forbids commenting on another user\'s ticket', async () => {
    const { app } = await makeTestApp();
    const a = await registerUser(app, { email: 'a@example.com' });
    const b = await registerUser(app, { email: 'b@example.com' });
    const id = await makeTicket(app, a.token);
    const res = await request(app).post(`/api/tickets/${id}/comments`).set('Authorization', `Bearer ${b.token}`).send({ body: 'sneaky' });
    expect(res.status).toBe(403);
  });

  it('admin can respond to any ticket', async () => {
    const { app, repo } = await makeTestApp();
    const user = await registerUser(app);
    const admin = await createAdmin(app, repo);
    const id = await makeTicket(app, user.token);
    const res = await request(app).post(`/api/tickets/${id}/comments`).set('Authorization', `Bearer ${admin.token}`).send({ body: 'We are looking into it' });
    expect(res.status).toBe(201);
    expect(res.body.data.authorRole).toBe('admin');
  });

  it('comments are associated with ticket and user and ordered', async () => {
    const { app, repo } = await makeTestApp();
    const user = await registerUser(app);
    const admin = await createAdmin(app, repo);
    const id = await makeTicket(app, user.token);
    await request(app).post(`/api/tickets/${id}/comments`).set('Authorization', `Bearer ${user.token}`).send({ body: 'first' });
    await request(app).post(`/api/tickets/${id}/comments`).set('Authorization', `Bearer ${admin.token}`).send({ body: 'second' });

    const res = await request(app).get(`/api/tickets/${id}/comments`).set('Authorization', `Bearer ${user.token}`);
    expect(res.body.data.length).toBe(2);
    expect(res.body.data[0].body).toBe('first');
    expect(res.body.data[1].body).toBe('second');
    expect(res.body.data[0].authorId).toBe(user.id);
    expect(res.body.data[1].authorId).toBe(admin.id);
  });

  it('comment count appears on ticket', async () => {
    const { app } = await makeTestApp();
    const user = await registerUser(app);
    const id = await makeTicket(app, user.token);
    await request(app).post(`/api/tickets/${id}/comments`).set('Authorization', `Bearer ${user.token}`).send({ body: 'x' });
    const res = await request(app).get(`/api/tickets/${id}`).set('Authorization', `Bearer ${user.token}`);
    expect(res.body.data.commentCount).toBe(1);
  });
});
