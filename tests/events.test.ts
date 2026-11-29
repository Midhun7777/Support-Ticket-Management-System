import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../src/events/EventBus';
import type { TicketCreatedEvent } from '../src/events/types';
import type { Ticket } from '../src/types';

const ticket: Ticket = {
  id: 't1',
  title: 'x',
  description: 'y',
  category: 'general',
  priority: 'medium',
  status: 'open',
  createdBy: 'u1',
  assignedTo: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  resolvedAt: null,
};

function ticketCreated(): TicketCreatedEvent {
  return { type: 'TicketCreated', occurredAt: new Date().toISOString(), actorId: 'u1', actorRole: 'user', ticket };
}

describe('EventBus', () => {
  it('notifies specific listeners', async () => {
    const bus = new EventBus();
    const handler = vi.fn();
    bus.on('TicketCreated', handler);
    await bus.emit(ticketCreated());
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('notifies wildcard listeners', async () => {
    const bus = new EventBus();
    const handler = vi.fn();
    bus.onAny(handler);
    await bus.emit(ticketCreated());
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('does not notify listeners for other event types', async () => {
    const bus = new EventBus();
    const handler = vi.fn();
    bus.on('TicketResolved', handler);
    await bus.emit(ticketCreated());
    expect(handler).not.toHaveBeenCalled();
  });

  it('supports unsubscribe', async () => {
    const bus = new EventBus();
    const handler = vi.fn();
    const off = bus.on('TicketCreated', handler);
    off();
    await bus.emit(ticketCreated());
    expect(handler).not.toHaveBeenCalled();
  });

  it('isolates listener failures and still runs other listeners', async () => {
    const bus = new EventBus();
    const good = vi.fn();
    bus.on('TicketCreated', () => {
      throw new Error('boom');
    });
    bus.on('TicketCreated', good);
    await expect(bus.emit(ticketCreated())).resolves.toBeUndefined();
    expect(good).toHaveBeenCalledTimes(1);
  });

  it('awaits async listeners', async () => {
    const bus = new EventBus();
    let done = false;
    bus.on('TicketCreated', async () => {
      await new Promise((r) => setTimeout(r, 5));
      done = true;
    });
    await bus.emit(ticketCreated());
    expect(done).toBe(true);
  });
});
