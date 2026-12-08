export type PluginRendererStatus = 'source' | 'loading' | 'ready' | 'error';

export interface PluginRendererSnapshot<T> {
  readonly source: string;
  readonly status: PluginRendererStatus;
  readonly renderer?: T;
  readonly error?: Error;
  readonly revision: number;
}

export interface PluginRendererStateOptions<T> {
  readonly source: string;
  readonly loadRenderer: () => Promise<T>;
}

/** Memoizes an ESM renderer load; failed imports can be retried. */
export function createRendererLoader<T>(loader: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined;
  return () => {
    if (!pending) {
      pending = Promise.resolve().then(loader).catch((error: unknown) => {
        pending = undefined;
        throw error;
      });
    }
    return pending;
  };
}

/**
 * Small DOM-free state holder for plugin NodeViews. Source stays available on
 * loading/error states, SSR never invokes the engine, and stale loads are ignored.
 */
export function createPluginRendererState<T>({ source, loadRenderer }: PluginRendererStateOptions<T>) {
  const loadOnce = createRendererLoader(loadRenderer);
  let snapshot: PluginRendererSnapshot<T> = { source, status: 'source', revision: 0 };
  let active = true;
  const listeners = new Set<() => void>();
  const publish = (next: PluginRendererSnapshot<T>) => {
    snapshot = next;
    for (const listener of listeners) listener();
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      let subscribed = true;
      return () => { if (subscribed) { subscribed = false; listeners.delete(listener); } };
    },
    setSource(nextSource: string) {
      if (!active || nextSource === snapshot.source) return;
      publish({ source: nextSource, status: 'source', revision: snapshot.revision + 1 });
    },
    async load(): Promise<PluginRendererSnapshot<T>> {
      if (!active || typeof window === 'undefined') return snapshot;
      if (snapshot.status === 'ready') return snapshot;
      const requestedRevision = snapshot.revision;
      if (snapshot.status !== 'loading') publish({ ...snapshot, status: 'loading', error: undefined });
      try {
        const renderer = await loadOnce();
        if (!active || snapshot.revision !== requestedRevision) return snapshot;
        publish({ ...snapshot, status: 'ready', renderer, error: undefined });
      } catch (reason) {
        if (!active || snapshot.revision !== requestedRevision) return snapshot;
        const error = reason instanceof Error ? reason : new Error(String(reason));
        publish({ ...snapshot, status: 'error', renderer: undefined, error });
      }
      return snapshot;
    },
    dispose() {
      if (!active) return;
      active = false;
      listeners.clear();
    },
  };
}

