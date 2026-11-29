import { AppError } from '../errors/AppError';
import { EventBus, eventBus } from '../events/EventBus';
import { newId } from '../utils/id';
import type { Repository } from '../repositories/Repository';
import type { AuthUser, Comment, Ticket } from '../types';

export class CommentService {
  constructor(
    private readonly repo: Repository,
    private readonly events: EventBus = eventBus,
  ) {}

  async addComment(user: AuthUser, ticketId: string, body: string): Promise<Comment> {
    const ticket = await this.repo.findTicketById(ticketId);
    if (!ticket) throw AppError.notFound('Ticket not found');
    this.assertCanComment(user, ticket);

    const comment = await this.repo.createComment({
      id: newId(),
      ticketId,
      authorId: user.id,
      authorRole: user.role,
      body,
    });

    // Fetch the (populated) ticket again for event listeners.
    const populated = (await this.repo.findTicketWithMetaById(ticketId)) ?? ticket;

    await this.events.emit({
      type: 'CommentAdded',
      occurredAt: new Date().toISOString(),
      actorId: user.id,
      actorRole: user.role,
      ticket: populated,
      comment,
    });

    return comment;
  }

  async listComments(user: AuthUser, ticketId: string): Promise<Comment[]> {
    const ticket = await this.repo.findTicketById(ticketId);
    if (!ticket) throw AppError.notFound('Ticket not found');
    this.assertCanView(user, ticket);
    return this.repo.listCommentsByTicket(ticketId);
  }

  private assertCanComment(user: AuthUser, ticket: Ticket): void {
    if (user.role === 'admin') return; // admins can respond to any ticket
    if (ticket.createdBy === user.id) return; // owners can comment on own tickets
    throw AppError.forbidden('You can only comment on your own tickets');
  }

  private assertCanView(user: AuthUser, ticket: Ticket): void {
    if (user.role === 'admin') return;
    if (ticket.createdBy === user.id) return;
    throw AppError.forbidden('You can only view comments on your own tickets');
  }
}
