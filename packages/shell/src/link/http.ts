import { type Answer, AnswerSchema, failure, validate } from "@agentpages/protocol";
import { SESSION_SCHEME } from "../session/session.js";
import type { ShellLink } from "../types.js";
import { type Posted, postJson } from "./post.js";

export interface Http {
  fetch: typeof fetch;
  /** The origin of the server, with no path. */
  origin: string;
  /** What proves who the viewer is. Nothing for an anonymous one. */
  session: string | undefined;
  /** How long the server may take to answer. */
  timeoutMs: number;
  /**
   * Called after a request with whether its answer was anything but `Unavailable`. An `Unavailable` says nothing once
   * a request sent after it was answered.
   */
  onReach: (reached: boolean) => void;
  /** Called when the server refuses the session, before the request is answered. */
  onSignedOut: () => void;
}

const failed = (error: "Unavailable" | "Unauthenticated", [requestId, message]: [string, string]): Answer => ({
  kind: "failure",
  failure: failure({ error, requestId, message }),
});

const isUnavailable = (answer: Answer): boolean => answer.kind === "failure" && answer.failure.error === "Unavailable";

/** What is sent where. */
interface Sending {
  route: string;
  body: { requestId: string };
  /** Aborted when nobody waits for the answer any more. */
  signal: AbortSignal | undefined;
}

const post = ({ fetch, origin, timeoutMs, session }: Http, { route, body, signal }: Sending): Promise<Posted> =>
  postJson({
    fetch,
    address: `${origin}${route}`,
    body,
    headers: session === undefined ? {} : { authorization: `${SESSION_SCHEME} ${session}` },
    signal: AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(signal === undefined ? [] : [signal])]),
  });

const answerOf = ({ status, body }: Posted, requestId: string): Answer => {
  if (status === 401) return failed("Unauthenticated", [requestId, "You are signed out."]);
  const read = validate(AnswerSchema, body);
  return read.ok ? read.value : failed("Unavailable", [requestId, "The server cannot be reached. Try again."]);
};

/**
 * A link over the routes `/host`, `/view` and `/open` of a server. It never rejects: status 401 is `Unauthenticated`,
 * and a network error, any other status but 200, a body that is not an `Answer` and a late answer are `Unavailable`.
 * So is a request given up, of which `onReach` is not told.
 */
export const httpLink = (http: Http): ShellLink => {
  const requests = { sent: 0, lastReached: 0 };
  const report = (answer: Answer, number: number): void => {
    const reached = !isUnavailable(answer);
    const newest = Math.max(requests.lastReached, number);
    if (reached) requests.lastReached = newest;
    if (reached || number === newest) http.onReach(reached);
  };
  const ask =
    (route: string) =>
    async (body: { requestId: string }, signal?: AbortSignal): Promise<Answer> => {
      requests.sent += 1;
      const number = requests.sent;
      const posted = await post(http, { route, body, signal });
      const answer = answerOf(posted, body.requestId);
      if (signal?.aborted !== true) report(answer, number);
      if (posted.status === 401) http.onSignedOut();
      return answer;
    };
  return { host: ask("/host"), view: ask("/view"), open: ask("/open") };
};
