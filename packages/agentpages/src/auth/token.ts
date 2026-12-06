import * as v from "valibot";
import { htmlResponse, htmlDocument } from "../http/html.js";
import { browserPost } from "../http/post.js";
import { refusal } from "../http/refusal.js";
import type { Authenticator } from "./authenticator.js";
import { checked, derived, same, type Secrets } from "./secrets.js";

const PATH = "/signin";

const COOKIE = "agentpages";

const YEAR_SECONDS = 31_536_000;

const isSecure = (request: Request): boolean => new URL(request.url).protocol === "https:";

const cookieName = (request: Request): string => (isSecure(request) ? `__Host-${COOKIE}` : COOKIE);

const cookie = (request: Request, session: string): string =>
  `${cookieName(request)}=${session}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${YEAR_SECONDS}${isSecure(request) ? "; Secure" : ""}`;

const isAgent = (request: Request, token: string): boolean => same(String(request.headers.get("authorization")), `Bearer ${token}`);

/** Whether one of the cookies of a request is the session. Another server of the same host can add its own. */
const isViewer = (request: Request, session: string): boolean =>
  String(request.headers.get("cookie"))
    .split("; ")
    .some((pair) => same(pair, `${cookieName(request)}=${session}`));

const signInPage = (): Promise<Response> =>
  Promise.resolve(
    htmlResponse(htmlDocument({ title: "Sign in", head: '<script type="module" src="/assets/signin.js"></script>', body: '<p role="status">Signing in.</p>' })),
  );

/**
 * One user, who has one token. An agent sends it as a bearer token. A browser exchanges it at `/signin` for a cookie
 * that is not the token. It throws when the token or the key is shorter than 32 characters.
 */
export const tokenAuthenticator = (secrets: Secrets): Authenticator => {
  const { subject, name, token, key } = checked(secrets);
  const session = derived(key, "session").toString("base64url");
  const signIn = browserPost(v.object({ token: v.string() }), (body, request) =>
    same(body.token, token) ? new Response(null, { status: 204, headers: { "set-cookie": cookie(request, session) } }) : refusal(401),
  );
  const answers = new Map([
    [`GET ${PATH}`, signInPage],
    [`POST ${PATH}`, signIn],
  ]);
  return {
    agent: (request) => Promise.resolve(isAgent(request, token) ? { kind: "agent", subject } : undefined),
    visitor: (request) =>
      Promise.resolve(isViewer(request, session) ? { kind: "viewer", subject, name } : { kind: "anonymous" }),
    respond: async (request) => {
      const answer = answers.get(`${request.method} ${new URL(request.url).pathname}`);
      return answer && (await answer(request));
    },
  };
};
