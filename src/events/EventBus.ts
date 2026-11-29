import type { DomainEvent, EventType } from './types';

export type EventHandler<E extends DomainEvent = DomainEvent> = (event: E) => Promise<void> | void;

/**
 * Minimal asynchronous event bus implementing a simple event-driven workflow.
 * Listeners registered for an event type are awaited; listener failures are
 * isolated so one failing action never blocks the others or the request.
 */
export class EventBus {
  private readonly handlers = new Map<EventType, EventHandler[]>();
  private readonly wildcardHandlers: EventHandler[] = [];

  /** Register a listener for a specific event type. Returns an unsubscribe fn. */
  on<T extends DomainEvent>(type: T['type'], handler: EventHandler<T>): () => void {
    const list = this.handlers.get(type) ?? [];
    list.push(handler as EventHandler);
    this.handlers.set(type, list);
    return () => {
      const current = this.handlers.get(type) ?? [];
      this.handlers.set(
        type,
        current.filter((h) => h !== (handler as EventHandler)),
      );
    };
  }

  /** Register a listener for every event. Returns an unsubscribe fn. */
  onAny(handler: EventHandler): () => void {
    this.wildcardHandlers.push(handler);
    return () => {
      const idx = this.wildcardHandlers.indexOf(handler);
      if (idx >= 0) this.wildcardHandlers.splice(idx, 1);
    };
  }

  /** Emit an event; awaits all listeners; never rejects. */
  async emit(event: DomainEvent): Promise<void> {
    const specific = this.handlers.get(event.type) ?? [];
    const listeners = [...specific, ...this.wildcardHandlers];
    await Promise.all(
      listeners.map(async (listener) => {
        try {
          await listener(event);
        } catch (err) {
          // Event action failures must not break the request or other actions.
          // eslint-disable-next-line no-console
          console.error(`[event] listener for "${event.type}" failed`, err);
        }
      }),
    );
  }
}

/** Shared application-wide event bus. */
export const eventBus = new EventBus();
