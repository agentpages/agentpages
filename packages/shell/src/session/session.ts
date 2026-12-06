const KEY = "agentpages.session";

/** The session this browser keeps. Nothing when it keeps none, or blocks storage. */
export const readSession = (): string | undefined => {
  try {
    return localStorage.getItem(KEY) ?? undefined;
  } catch {
    return undefined;
  }
};

/** Keeps a session, and says whether the browser let it. */
export const keepSession = (session: string): boolean => {
  try {
    localStorage.setItem(KEY, session);
    return true;
  } catch {
    return false;
  }
};

/** Forgets a session, unless the browser keeps another by now. */
export const forgetSession = (session: string | undefined): void => {
  if (readSession() === session) localStorage.removeItem(KEY);
};
