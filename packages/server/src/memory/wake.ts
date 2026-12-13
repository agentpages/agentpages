import type { Key, Wake } from "@agentpages/storage";

interface Watcher {
  key: Key;
  woken: () => void;
}

/** A Wake within one process. */
export const createMemoryWake = (): Wake => {
  const watchers = new Set<Watcher>();
  return {
    wake: (key) => {
      for (const watcher of watchers) if (watcher.key === key) watcher.woken();
      return Promise.resolve();
    },
    watch: (key, woken) => {
      const watcher = { key, woken };
      watchers.add(watcher);
      return Promise.resolve(() => {
        watchers.delete(watcher);
      });
    },
  };
};
