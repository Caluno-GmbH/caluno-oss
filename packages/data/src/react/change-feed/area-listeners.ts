import type { ChangeArea } from './query-meta';

interface AreaListener {
  areas: readonly ChangeArea[];
  callback: () => void;
}

/**
 * Callbacks that want to hear about feed answers without owning a query, such
 * as a server-rendered page that calls `router.refresh()`. The feed notifies
 * it from the same place it invalidates queries, so a held (queued) answer
 * reaches listeners only when it reaches queries.
 */
export class AreaListenerRegistry {
  private readonly listeners = new Set<AreaListener>();

  /** Returns the unregister function. */
  register(areas: readonly ChangeArea[], callback: () => void): () => void {
    const listener: AreaListener = { areas, callback };
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Calls each listener once if any of its areas is in `changed`. */
  notifyAreas(changed: ReadonlySet<ChangeArea>): void {
    this.notifyWhere((listener) =>
      listener.areas.some((area) => changed.has(area)),
    );
  }

  /** Calls every listener once: the feed was reset, so anything may differ. */
  notifyAll(): void {
    this.notifyWhere(() => true);
  }

  /**
   * Iterates a snapshot so a callback may (un)register listeners; one
   * unregistered by an earlier callback in the same pass is skipped.
   */
  private notifyWhere(matches: (listener: AreaListener) => boolean): void {
    for (const listener of [...this.listeners]) {
      if (this.listeners.has(listener) && matches(listener)) {
        listener.callback();
      }
    }
  }
}
