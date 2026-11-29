import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createAdmin, makeTestApp, registerUser } from './helpers';

const TICKET = { title: 'Help', description: 'Something broke', category: 'technical', priority: 'high' };

describe('Notifications', () => {
  it('notifies admins when a user creates a ticket', async () => {
    const { app, repo } = await makeTestApp();
    const admin = await createAdmin(app, repo);
    const user = await registerUser(app);

    await request(app).post('/api/tickets').set('Authorization', `Bearer ${user.token}`).send(TICKET);

    const res = await request(app).get('/api/notifications').set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBeGreaterThanOrEqual(1);
    expect(res.body.data.some((n: { type: string }) => n.type === 'ticket_created')).toBe(true);
  });

  it('notifies ticket owner when status changes', async () => {
    const { app, repo } = await makeTestApp();
    const user = await registerUser(app);
    const admin = await createAdmin(app, repo);
    const created = await request(app).post('/api/tickets').set('Authorization', `Bearer ${user.token}`).send(TICKET);
    const id = created.body.data.id;

    await request(app).patch(`/api/admin/tickets/${id}`).set('Authorization', `Bearer ${admin.token}`).send({ status: 'resolved' });

    const res = await request(app).get('/api/notifications').set('Authorization', `Bearer ${user.token}`);
    const types = res.body.data.map((n: { type: string }) => n.type);
    expect(types).toContain('status_changed');
    expect(types).toContain('ticket_resolved');
  });

  it('notifies owner when someone comments', async () => {
    const { app, repo } = await makeTestApp();
    const user = await registerUser(app);
    const admin = await createAdmin(app, repo);
    const created = await request(app).post('/api/tickets').set('Authorization', `Bearer ${user.token}`).send(TICKET);
    const id = created.body.data.id;

    await request(app).post(`/api/tickets/${id}/comments`).set('Authorization', `Bearer ${admin.token}`).send({ body: 'Looking into it' });

    const res = await request(app).get('/api/notifications').set('Authorization', `Bearer ${user.token}`);
    expect(res.body.data.some((n: { type: string }) => n.type === 'comment_added')).toBe(true);
  });

  it('unread count + mark read + mark all read', async () => {
    const { app, repo } = await makeTestApp();
    const admin = await createAdmin(app, repo);
    const user = await registerUser(app);
    await request(app).post('/api/tickets').set('Authorization', `Bearer ${user.token}`).send(TICKET);

    let count = await request(app).get('/api/notifications/unread-count').set('Authorization', `Bearer ${admin.token}`);
    const unreadBefore = count.body.data.count;
    expect(unreadBefore).toBeGreaterThanOrEqual(1);

    const list = await request(app).get('/api/notifications').set('Authorization', `Bearer ${admin.token}`);
    const notifId = list.body.data[0].id;
    await request(app).patch(`/api/notifications/${notifId}/read`).set('Authorization', `Bearer ${admin.token}`);
    count = await request(app).get('/api/notifications/unread-count').set('Authorization', `Bearer ${admin.token}`);
    expect(count.body.data.count).toBe(unreadBefore - 1);

    await request(app).post('/api/notifications/read-all').set('Authorization', `Bearer ${admin.token}`);
    count = await request(app).get('/api/notifications/unread-count').set('Authorization', `Bearer ${admin.token}`);
    expect(count.body.data.count).toBe(0);
  });

  it('notifications are private to the recipient', async () => {
    const { app, repo } = await makeTestApp();
    const admin = await createAdmin(app, repo);
    const user = await registerUser(app);
    await request(app).post('/api/tickets').set('Authorization', `Bearer ${user.token}`).send(TICKET);

    // admin has notifications; user (the actor) does not get self-notification
    const userRes = await request(app).get('/api/notifications').set('Authorization', `Bearer ${user.token}`);
    expect(userRes.body.data.every((n: { userId: string }) => n.userId === user.id)).toBe(true);
  });

  it('requires auth', async () => {
    const { app } = await makeTestApp();
    expect((await request(app).get('/api/notifications')).status).toBe(401);
  });
});
