/** What a held request waits on. Nothing that happens between two waits is missed. */
export interface Latch {
  /** Lets the wait go on, or the next one when nobody waits now. */
  stir: () => void;
  /** Lets the wait go on for the last time. */
  finish: () => void;
  isOver: () => boolean;
  /** Resolves once it was stirred since it last resolved. */
  next: () => Promise<void>;
}

export const createLatch = (): Latch => {
  const state = { isStirred: false, isOver: false, go: (): void => {} };
  const stir = (): void => {
    state.isStirred = true;
    state.go();
  };
  return {
    stir,
    finish: () => {
      state.isOver = true;
      stir();
    },
    isOver: () => state.isOver,
    next: async () => {
      await new Promise<void>((resolve) => {
        state.go = resolve;
        if (state.isStirred) resolve();
      });
      state.isStirred = false;
    },
  };
};
