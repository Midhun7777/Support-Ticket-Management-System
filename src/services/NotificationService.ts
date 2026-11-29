import { AppError } from '../errors/AppError';
import type { Repository } from '../repositories/Repository';
import type { Notification, Paginated, Pagination } from '../types';

export class NotificationService {
  constructor(private readonly repo: Repository) {}

  async list(userId: string, pagination: Pagination, unreadOnly: boolean): Promise<Paginated<Notification>> {
    return this.repo.listNotifications(userId, pagination, unreadOnly);
  }

  async unreadCount(userId: string): Promise<number> {
    return this.repo.countUnreadNotifications(userId);
  }

  async markRead(userId: string, id: string): Promise<void> {
    const ok = await this.repo.markNotificationRead(userId, id);
    if (!ok) throw AppError.notFound('Notification not found');
  }

  async markAllRead(userId: string): Promise<number> {
    return this.repo.markAllNotificationsRead(userId);
  }
}
