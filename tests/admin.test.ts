import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createAdmin, makeTestApp, registerUser } from './helpers';

const TICKET = { title: 'Something is broken', description: 'Please fix', category: 'technical', priority: 'low' };

async function seedTicket(app: any, token: string, body: any = TICKET) {
  const res = await request(app).post('/api/tickets').set('Authorization', `Bearer ${token}`).send(body);
  return res.body.data.id as string;
}

describe('Admin management', () => {
  it('admin can view all tickets across users', async () => {
    const { app, repo } = await makeTestApp();
    const userA = await registerUser(app, { email: 'a@example.com' });
    const userB = await registerUser(app, { email: 'b@example.com' });
    const admin = await createAdmin(app, repo);

    await seedTicket(app, userA.token);
    await seedTicket(app, userB.token);

    const res = await request(app).get('/api/admin/tickets').set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(2);
  });

  it('admin can filter by status and priority', async () => {
    const { app, repo } = await makeTestApp();
    const user = await registerUser(app);
    const admin = await createAdmin(app, repo);

    const id1 = await seedTicket(app, user.token, { ...TICKET, priority: 'urgent' });
    await seedTicket(app, user.token, { ...TICKET, priority: 'low' });

    // mark one resolved
    await request(app).patch(`/api/admin/tickets/${id1}`).set('Authorization', `Bearer ${admin.token}`).send({ status: 'resolved' });

    const byPriority = await request(app).get('/api/admin/tickets?priority=urgent').set('Authorization', `Bearer ${admin.token}`);
    expect(byPriority.body.pagination.total).toBe(1);

    const byStatus = await request(app).get('/api/admin/tickets?status=resolved').set('Authorization', `Bearer ${admin.token}`);
    expect(byStatus.body.pagination.total).toBe(1);

    const byBoth = await request(app).get('/api/admin/tickets?status=resolved&priority=urgent').set('Authorization', `Bearer ${admin.token}`);
    expect(byBoth.body.pagination.total).toBe(1);
  });

  it('admin can update status and priority', async () => {
    const { app, repo } = await makeTestApp();
    const user = await registerUser(app);
    const admin = await createAdmin(app, repo);
    const id = await seedTicket(app, user.token);

    const res = await request(app)
      .patch(`/api/admin/tickets/${id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'in_progress', priority: 'high' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('in_progress');
    expect(res.body.data.priority).toBe('high');
  });

  it('setting resolved sets resolvedAt; reopening clears it', async () => {
    const { app, repo } = await makeTestApp();
    const user = await registerUser(app);
    const admin = await createAdmin(app, repo);
    const id = await seedTicket(app, user.token);

    const resolved = await request(app).patch(`/api/admin/tickets/${id}`).set('Authorization', `Bearer ${admin.token}`).send({ status: 'resolved' });
    expect(resolved.body.data.resolvedAt).toBeTruthy();

    const reopened = await request(app).patch(`/api/admin/tickets/${id}`).set('Authorization', `Bearer ${admin.token}`).send({ status: 'in_progress' });
    expect(reopened.body.data.resolvedAt).toBeNull();
  });

  it('admin can view ticket detail with comments', async () => {
    const { app, repo } = await makeTestApp();
    const user = await registerUser(app);
    const admin = await createAdmin(app, repo);
    const id = await seedTicket(app, user.token);
    await request(app).post(`/api/tickets/${id}/comments`).set('Authorization', `Bearer ${user.token}`).send({ body: 'any update?' });

    const detail = await request(app).get(`/api/tickets/${id}`).set('Authorization', `Bearer ${admin.token}`);
    expect(detail.status).toBe(200);
    const comments = await request(app).get(`/api/tickets/${id}/comments`).set('Authorization', `Bearer ${admin.token}`);
    expect(comments.body.data.length).toBe(1);
  });

  it('admin can manage tickets from different users', async () => {
    const { app, repo } = await makeTestApp();
    const user = await registerUser(app, { email: 'a@example.com' });
    const admin = await createAdmin(app, repo);
    const id = await seedTicket(app, user.token);
    const res = await request(app).patch(`/api/admin/tickets/${id}`).set('Authorization', `Bearer ${admin.token}`).send({ status: 'closed' });
    expect(res.status).toBe(200);
  });

  it('dashboard stats reflect tickets', async () => {
    const { app, repo } = await makeTestApp();
    const user = await registerUser(app);
    const admin = await createAdmin(app, repo);

    const id = await seedTicket(app, user.token, { ...TICKET, priority: 'high', category: 'billing' });
    await seedTicket(app, user.token, { ...TICKET, priority: 'low' });
    await request(app).patch(`/api/admin/tickets/${id}`).set('Authorization', `Bearer ${admin.token}`).send({ status: 'resolved' });

    const res = await request(app).get('/api/admin/stats').set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    const s = res.body.data;
    expect(s.total).toBe(2);
    expect(s.resolved).toBe(1);
    expect(s.open).toBe(1);
    expect(s.unresolved).toBe(1);
    expect(s.byPriority.high).toBe(1);
    expect(s.byCategory.billing).toBe(1);
  });

  it('activity log records events', async () => {
    const { app, repo } = await makeTestApp();
    const user = await registerUser(app);
    const admin = await createAdmin(app, repo);
    const id = await seedTicket(app, user.token);
    await request(app).post(`/api/tickets/${id}/comments`).set('Authorization', `Bearer ${user.token}`).send({ body: 'hi' });
    await request(app).patch(`/api/admin/tickets/${id}`).set('Authorization', `Bearer ${admin.token}`).send({ status: 'resolved' });

    const res = await request(app).get('/api/admin/activity').set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    const types = res.body.data.map((a: { eventType: string }) => a.eventType);
    expect(types).toContain('TicketCreated');
    expect(types).toContain('CommentAdded');
    expect(types).toContain('StatusChanged');
    expect(types).toContain('TicketResolved');

    const filtered = await request(app).get('/api/admin/activity?eventType=TicketResolved').set('Authorization', `Bearer ${admin.token}`);
    expect(filtered.body.data.every((a: { eventType: string }) => a.eventType === 'TicketResolved')).toBe(true);
  });

  it('non-admin cannot read activity log', async () => {
    const { app } = await makeTestApp();
    const user = await registerUser(app);
    const res = await request(app).get('/api/admin/activity').set('Authorization', `Bearer ${user.token}`);
    expect(res.status).toBe(403);
  });
});
