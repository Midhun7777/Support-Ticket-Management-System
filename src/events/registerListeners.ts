import { newId } from '../utils/id';
import type { EventType, NotificationType, Ticket } from '../types';
import type { Repository } from '../repositories/Repository';
import type { EventBus } from './EventBus';
import type { DomainEvent } from './types';

function summaryFor(event: DomainEvent): string {
  const who = event.actorRole ? `${event.actorRole}` : 'system';
  switch (event.type) {
    case 'TicketCreated':
      return `${who} created ticket "${event.ticket.title}"`;
    case 'TicketUpdated':
      return `${who} updated ticket "${event.ticket.title}" (${event.changes.join(', ')})`;
    case 'StatusChanged':
      return `${who} changed status of "${event.ticket.title}" from ${event.from} to ${event.to}`;
    case 'TicketResolved':
      return `${who} resolved ticket "${event.ticket.title}"`;
    case 'CommentAdded':
      return `${who} commented on ticket "${event.ticket.title}"`;
    default:
      return 'event';
  }
}

function notificationType(event: DomainEvent): NotificationType {
  switch (event.type) {
    case 'TicketCreated':
      return 'ticket_created';
    case 'TicketUpdated':
      return 'ticket_updated';
    case 'StatusChanged':
      return 'status_changed';
    case 'TicketResolved':
      return 'ticket_resolved';
    case 'CommentAdded':
      return 'comment_added';
    default:
      return 'ticket_updated';
  }
}

/**
 * Wire domain events to side-effects:
 *  - append an immutable record to the activity log
 *  - generate in-app notifications for relevant users
 */
export function registerEventListeners(bus: EventBus, repo: Repository): void {
  // 1) Activity log for every event.
  bus.onAny(async (event: DomainEvent) => {
    const eventType = event.type as EventType;
    await repo.insertActivity({
      id: newId(),
      eventType,
      ticketId: event.ticket?.id ?? null,
      actorId: event.actorId,
      actorRole: event.actorRole,
      summary: summaryFor(event),
      metadata: buildMetadata(event),
    });
  });

  // 2) Notifications.
  bus.onAny(async (event: DomainEvent) => {
    const targets = await resolveNotificationTargets(repo, event);
    const type = notificationType(event);
    const ticket: Ticket | undefined = event.ticket;
    await Promise.all(
      targets.map((userId) =>
        repo.createNotification({
          id: newId(),
          userId,
          type,
          title: titleFor(event),
          body: summaryFor(event),
          ticketId: ticket?.id ?? null,
        }),
      ),
    );
  });
}

function buildMetadata(event: DomainEvent): Record<string, unknown> {
  switch (event.type) {
    case 'TicketCreated':
      return { ticketId: event.ticket.id };
    case 'TicketUpdated':
      return { ticketId: event.ticket.id, changes: event.changes };
    case 'StatusChanged':
      return { ticketId: event.ticket.id, from: event.from, to: event.to };
    case 'TicketResolved':
      return { ticketId: event.ticket.id, from: event.from };
    case 'CommentAdded':
      return { ticketId: event.ticket.id, commentId: event.comment.id };
    default:
      return {};
  }
}

function titleFor(event: DomainEvent): string {
  switch (event.type) {
    case 'TicketCreated':
      return 'New ticket created';
    case 'TicketUpdated':
      return 'Ticket updated';
    case 'StatusChanged':
      return 'Ticket status changed';
    case 'TicketResolved':
      return 'Ticket resolved';
    case 'CommentAdded':
      return 'New comment';
    default:
      return 'Notification';
  }
}

async function resolveNotificationTargets(repo: Repository, event: DomainEvent): Promise<string[]> {
  const targets = new Set<string>();
  const ticket = event.ticket;
  const actorId = event.actorId;

  const admins = await repo.findAdmins();
  const adminIds = admins.map((a) => a.id);

  switch (event.type) {
    case 'TicketCreated':
      // Notify admins of new tickets (except if an admin created it).
      adminIds.forEach((id) => {
        if (id !== actorId) targets.add(id);
      });
      break;
    case 'CommentAdded': {
      // Notify ticket owner if someone else commented.
      if (ticket && ticket.createdBy !== actorId) targets.add(ticket.createdBy);
      // If a regular user comments, alert admins so they can respond.
      if (event.actorRole === 'user') {
        adminIds.forEach((id) => {
          if (id !== actorId && id !== ticket?.createdBy) targets.add(id);
        });
      }
      break;
    }
    case 'TicketResolved':
    case 'StatusChanged':
    case 'TicketUpdated':
    default: {
      // Notify ticket owner if someone else made the change.
      if (ticket && ticket.createdBy !== actorId) targets.add(ticket.createdBy);
      break;
    }
  }

  // Never notify the actor about their own action.
  if (actorId) targets.delete(actorId);
  return [...targets];
}
