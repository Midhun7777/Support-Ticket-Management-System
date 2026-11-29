import type { Repository } from '../repositories/Repository';
import type { ActivityQuery } from '../repositories/Repository';
import type { ActivityLog, Paginated } from '../types';

export class ActivityService {
  constructor(private readonly repo: Repository) {}

  async list(query: ActivityQuery): Promise<Paginated<ActivityLog>> {
    return this.repo.listActivity(query);
  }
}
