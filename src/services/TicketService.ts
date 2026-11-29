import { AppError } from '../errors/AppError';
import { EventBus, eventBus } from '../events/EventBus';
import { newId } from '../utils/id';
import type { Repository } from '../repositories/Repository';
import type {
  AuthUser,
  Ticket,
  TicketQuery,
  TicketStatus,
  TicketWithMeta,
  Paginated,
  TicketStats,
} from '../types';
import type {
  AdminUpdateTicketInput,
  CreateTicketInput,
  UpdateTicketInput,
} from '../validation/schemas';

const EDITABLE_FOR_OWNER: TicketStatus[] = ['open', 'in_progress'];

export class TicketService {
  constructor(
    private readonly repo: Repository,
    private readonly events: EventBus = eventBus,
  ) {}

  // -----------------------------------------------------------------------
  // Create
  // -----------------------------------------------------------------------
  async createTicket(user: AuthUser, input: CreateTicketInput): Promise<TicketWithMeta> {
    const ticket = await this.repo.createTicket({
      id: newId(),
      title: input.title,
      description: input.description,
      category: input.category,
      priority: input.priority,
      status: 'open',
      createdBy: user.id,
    });

    await this.events.emit({
      type: 'TicketCreated',
      occurredAt: new Date().toISOString(),
      actorId: user.id,
      actorRole: user.role,
      ticket,
    });

    return (await this.repo.findTicketWithMetaById(ticket.id)) ?? ticket;
  }

  // -----------------------------------------------------------------------
  // Read
  // -----------------------------------------------------------------------
  async getTicket(user: AuthUser, id: string): Promise<TicketWithMeta> {
    const ticket = await this.repo.findTicketWithMetaById(id);
    if (!ticket) throw AppError.notFound('Ticket not found');
    this.assertCanView(user, ticket);
    return ticket;
  }

  async listTickets(user: AuthUser, query: TicketQuery): Promise<Paginated<TicketWithMeta>> {
    // Non-admin users can only ever see their own tickets.
    const effective: TicketQuery =
      user.role === 'admin'
        ? query
        : { ...query, ownerId: user.id, createdBy: undefined };
    return this.repo.listTickets(effective);
  }

  async getStats(): Promise<TicketStats> {
    return this.repo.getTicketStats();
  }

  // -----------------------------------------------------------------------
  // Update (content) - owner or admin
  // -----------------------------------------------------------------------
  async updateTicket(user: AuthUser, id: string, input: UpdateTicketInput): Promise<TicketWithMeta> {
    const ticket = await this.repo.findTicketById(id);
    if (!ticket) throw AppError.notFound('Ticket not found');
    this.assertCanEdit(user, ticket);

    const patch: Parameters<Repository['updateTicket']>[1] = {};
    const changes: string[] = [];
    if (input.title !== undefined) {
      patch.title = input.title;
      changes.push('title');
    }
    if (input.description !== undefined) {
      patch.description = input.description;
      changes.push('description');
    }
    if (input.category !== undefined) {
      patch.category = input.category;
      changes.push('category');
    }
    if (input.priority !== undefined) {
      patch.priority = input.priority;
      changes.push('priority');
    }

    const updated = await this.repo.updateTicket(id, patch);
    if (!updated) throw AppError.notFound('Ticket not found');

    await this.events.emit({
      type: 'TicketUpdated',
      occurredAt: new Date().toISOString(),
      actorId: user.id,
      actorRole: user.role,
      ticket: updated,
      changes,
    });

    return (await this.repo.findTicketWithMetaById(id)) ?? updated;
  }

  // -----------------------------------------------------------------------
  // Update (status / priority / assignment) - admin only
  // -----------------------------------------------------------------------
  async adminUpdateTicket(admin: AuthUser, id: string, input: AdminUpdateTicketInput): Promise<TicketWithMeta> {
    const ticket = await this.repo.findTicketById(id);
    if (!ticket) throw AppError.notFound('Ticket not found');

    const patch: Parameters<Repository['updateTicket']>[1] = {};
    const changes: string[] = [];

    if (input.priority !== undefined && input.priority !== ticket.priority) {
      patch.priority = input.priority;
      changes.push('priority');
    }

    if (input.assignedTo !== undefined && input.assignedTo !== ticket.assignedTo) {
      if (input.assignedTo !== null) {
        const assignee = await this.repo.findUserById(input.assignedTo);
        if (!assignee) throw AppError.badRequest('assignedTo user does not exist');
      }
      patch.assignedTo = input.assignedTo;
      changes.push('assignedTo');
    }

    let statusChanged = false;
    let previousStatus: TicketStatus = ticket.status;
    if (input.status !== undefined && input.status !== ticket.status) {
      patch.status = input.status;
      changes.push('status');
      statusChanged = true;
      // resolved timestamp management
      if (input.status === 'resolved') {
        patch.resolvedAt = new Date().toISOString();
      } else if (input.status === 'open' || input.status === 'in_progress') {
        patch.resolvedAt = null; // reopening clears resolution
      }
    }

    const updated = await this.repo.updateTicket(id, patch);
    if (!updated) throw AppError.notFound('Ticket not found');

    // Content/assignment change event.
    if (changes.some((c) => c !== 'status')) {
      await this.events.emit({
        type: 'TicketUpdated',
        occurredAt: new Date().toISOString(),
        actorId: admin.id,
        actorRole: admin.role,
        ticket: updated,
        changes: changes.filter((c) => c !== 'status'),
      });
    }

    if (statusChanged) {
      await this.events.emit({
        type: 'StatusChanged',
        occurredAt: new Date().toISOString(),
        actorId: admin.id,
        actorRole: admin.role,
        ticket: updated,
        from: previousStatus,
        to: updated.status,
      });
      if (updated.status === 'resolved') {
        await this.events.emit({
          type: 'TicketResolved',
          occurredAt: new Date().toISOString(),
          actorId: admin.id,
          actorRole: admin.role,
          ticket: updated,
          from: previousStatus,
        });
      }
    }

    return (await this.repo.findTicketWithMetaById(id)) ?? updated;
  }

  // -----------------------------------------------------------------------
  // Delete - owner (when appropriate) or admin
  // -----------------------------------------------------------------------
  async deleteTicket(user: AuthUser, id: string): Promise<void> {
    const ticket = await this.repo.findTicketById(id);
    if (!ticket) throw AppError.notFound('Ticket not found');
    this.assertCanDelete(user, ticket);
    await this.repo.deleteTicket(id);
  }

  // -----------------------------------------------------------------------
  // Access control
  // -----------------------------------------------------------------------
  assertCanView(user: AuthUser, ticket: Ticket): void {
    if (user.role === 'admin') return;
    if (ticket.createdBy === user.id) return;
    throw AppError.forbidden('You can only access your own tickets');
  }

  private assertCanEdit(user: AuthUser, ticket: Ticket): void {
    if (user.role === 'admin') return;
    if (ticket.createdBy !== user.id) {
      throw AppError.forbidden('You can only edit your own tickets');
    }
    if (!EDITABLE_FOR_OWNER.includes(ticket.status)) {
      throw AppError.forbidden(`Cannot edit a ticket that is ${ticket.status}`);
    }
  }

  private assertCanDelete(user: AuthUser, ticket: Ticket): void {
    if (user.role === 'admin') return;
    if (ticket.createdBy !== user.id) {
      throw AppError.forbidden('You can only delete your own tickets');
    }
    if (!EDITABLE_FOR_OWNER.includes(ticket.status)) {
      throw AppError.forbidden(`Cannot delete a ticket that is ${ticket.status}`);
    }
  }
}
// (end)
