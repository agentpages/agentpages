import * as v from "valibot";
import { htmlResponse, htmlDocument } from "../http/html.js";
import { browserPost } from "../http/post.js";
import { refusal } from "../http/refusal.js";
import type { Authenticator } from "./authenticator.js";
import { checked, derived, same, type Secrets } from "./secrets.js";
import { SESSION_SCHEME } from "./session.js";

const PATH = "/signin";

interface Proof {
  scheme: string;
  secret: string;
}

/** Whether a request presents a secret under a scheme, which it may write in any case. */
const presents = (request: Request, { scheme, secret }: Proof): boolean => {
  const header = String(request.headers.get("authorization"));
  return same(header.replace(new RegExp(`^${scheme} `, "iu"), `${scheme} `), `${scheme} ${secret}`);
};

const signInPage = (): Promise<Response> =>
  Promise.resolve(
    htmlResponse(htmlDocument({ title: "Sign in", head: '<script type="module" src="/assets/signin.js"></script>', body: '<p role="status">Signing in.</p>' })),
  );

/**
 * One user, who has one token. An agent sends it as a bearer token. A browser exchanges it at `/signin` for a session,
 * which another token ends. It throws when the token or the key is shorter than 32 characters.
 */
export const tokenAuthenticator = (secrets: Secrets): Authenticator => {
  const { subject, name, token, key } = checked(secrets);
  const session = derived(key, `session ${token}`).toString("base64url");
  const signIn = browserPost(v.object({ token: v.string() }), (body) => (same(body.token, token) ? Response.json({ session }) : refusal(401)));
  const answers = new Map([
    [`GET ${PATH}`, signInPage],
    [`POST ${PATH}`, signIn],
  ]);
  return {
    agent: (request) => Promise.resolve(presents(request, { scheme: "Bearer", secret: token }) ? { kind: "agent", subject } : undefined),
    visitor: (request) => {
      if (!request.headers.has("authorization")) return Promise.resolve({ kind: "anonymous" });
      return Promise.resolve(presents(request, { scheme: SESSION_SCHEME, secret: session }) ? { kind: "viewer", subject, name } : undefined);
    },
    respond: async (request) => {
      const answer = answers.get(`${request.method} ${new URL(request.url).pathname}`);
      return answer && (await answer(request));
    },
  };
};
