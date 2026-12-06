import { refusal } from "./refusal.js";

type Answer = (request: Request) => Response | Promise<Response>;

export interface Route {
  /** What the log calls it. */
  name: string;
  answer: Answer;
}

/** What one origin serves. */
export interface Site {
  /** The headers of every response that does not set its own. */
  headers: Record<string, string>;
  route: (request: Request) => Route;
}

/** What any host serves that the deployment does not have. */
export const ELSEWHERE: Site = { headers: {}, route: () => ({ name: "elsewhere", answer: () => refusal(403) }) };

export interface PathRoute extends Route {
  method: "GET" | "POST";
  path: RegExp;
}

/** The route of a request. One of another method is refused, and `otherwise` takes a path no route has. */
export const routeIn =
  (routes: PathRoute[], otherwise: Route) =>
  (request: Request): Route => {
    const { pathname } = new URL(request.url);
    const found = routes.find(({ path }) => path.test(pathname));
    if (found === undefined) return otherwise;
    const { name, method, answer } = found;
    return { name, answer: request.method === method ? answer : () => refusal(405, { allow: method }) };
  };

/** `response` with the headers of its site. */
export const dressed = (response: Response, { headers }: Site): Response => {
  const all = new Headers(response.headers);
  Object.entries(headers)
    .filter(([name]) => !all.has(name))
    .forEach(([name, value]) => {
      all.set(name, value);
    });
  return new Response(response.body, { status: response.status, headers: all });
};
