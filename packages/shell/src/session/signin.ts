import { type Posted, postJson } from "../link/post.js";
import { isRecord } from "../records.js";
import { keepSession } from "./session.js";

const keep = (session: string): string =>
  keepSession(session) ? "You are signed in." : "This browser blocks storage, so you cannot sign in.";

const outcomeOf = ({ status, body }: Posted): string => {
  if (status === 401) return "This sign-in link is not valid. Open the one agentpages printed last.";
  return isRecord(body) && typeof body.session === "string"
    ? keep(body.session)
    : "The server cannot be reached. Open the sign-in link again.";
};

/** Trades the token of a sign-in link for a session, and keeps it. Resolves to what to tell the viewer. */
export const signIn = async (origin: string, token: string): Promise<string> =>
  token === ""
    ? "Open the sign-in link that agentpages printed."
    : outcomeOf(await postJson({ fetch, address: `${origin}/signin`, body: { token } }));
