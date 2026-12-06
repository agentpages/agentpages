import { type Answer, AnswerSchema, failure, validate } from "@agentpages/protocol";
import type { ShellLink } from "../types.js";

export interface Http {
  fetch: typeof fetch;
  /** The origin of the server, with no path. */
  origin: string;
  /** How long the server may take to answer. */
  timeoutMs: number;
  /** Called after every request with whether its answer was anything but `Unavailable`. */
  onReach: (reached: boolean) => void;
}

const unavailable = (requestId: string): Answer => ({
  kind: "failure",
  failure: failure({ error: "Unavailable", requestId, message: "The server cannot be reached. Try again." }),
});

const isUnavailable = (answer: Answer): boolean => answer.kind === "failure" && answer.failure.error === "Unavailable";

const post = async ({ fetch, origin, timeoutMs }: Http, [route, request]: [string, object]): Promise<unknown> => {
  const response = await fetch(`${origin}${route}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(timeoutMs),
  });
  return response.status === 200 ? response.json() : undefined;
};

/**
 * A link over the routes `/host`, `/view` and `/open` of a server. It never rejects: a network error, a status other
 * than 200, a body that is not an `Answer` and a late answer are `Unavailable`.
 */
export const httpLink = (http: Http): ShellLink => {
  const ask =
    (route: string) =>
    async (request: { requestId: string }): Promise<Answer> => {
      const body = await post(http, [route, request]).catch(() => {});
      const read = validate(AnswerSchema, body);
      const answer = read.ok ? read.value : unavailable(request.requestId);
      http.onReach(!isUnavailable(answer));
      return answer;
    };
  return { host: ask("/host"), view: ask("/view"), open: ask("/open") };
};
