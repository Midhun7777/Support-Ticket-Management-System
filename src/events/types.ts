import type { Role, Ticket, TicketPriority, TicketStatus, Comment } from '../types';

export type EventType =
  | 'TicketCreated'
  | 'TicketUpdated'
  | 'StatusChanged'
  | 'CommentAdded'
  | 'TicketResolved';

export interface BaseEvent {
  type: EventType;
  occurredAt: string;
  actorId: string | null;
  actorRole: Role | null;
}

export interface TicketCreatedEvent extends BaseEvent {
  type: 'TicketCreated';
  ticket: Ticket;
}

export interface TicketUpdatedEvent extends BaseEvent {
  type: 'TicketUpdated';
  ticket: Ticket;
  changes: string[];
}

export interface StatusChangedEvent extends BaseEvent {
  type: 'StatusChanged';
  ticket: Ticket;
  from: TicketStatus;
  to: TicketStatus;
}

export interface TicketResolvedEvent extends BaseEvent {
  type: 'TicketResolved';
  ticket: Ticket;
  from: TicketStatus;
}

export interface CommentAddedEvent extends BaseEvent {
  type: 'CommentAdded';
  ticket: Ticket;
  comment: Comment;
}

export type DomainEvent =
  | TicketCreatedEvent
  | TicketUpdatedEvent
  | StatusChangedEvent
  | TicketResolvedEvent
  | CommentAddedEvent;

// Re-export for convenience.
export type { TicketPriority };
