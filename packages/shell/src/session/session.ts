/** The scheme of the `Authorization` header that carries a session. */
export const SESSION_SCHEME = "Session";

const KEY = "agentpages.session";

/** What `use` makes of the storage of the browser, or `blocked` when the browser blocks it. */
const withStorage = <T>(use: () => T, blocked: T): T => {
  try {
    return use();
  } catch {
    return blocked;
  }
};

/** The session this browser keeps. Nothing when it keeps none, or blocks storage. */
export const readSession = (): string | undefined => withStorage(() => localStorage.getItem(KEY), null) ?? undefined;

/** Keeps a session, if the browser lets it. */
export const keepSession = (session: string): "kept" | "blocked" =>
  withStorage(() => {
    localStorage.setItem(KEY, session);
    return "kept";
  }, "blocked");

/** Forgets a session, unless the browser keeps another by now or blocks storage. */
export const forgetSession = (session: string | undefined): void => {
  withStorage<unknown>(() => {
    if (readSession() === session) localStorage.removeItem(KEY);
  }, null);
};
