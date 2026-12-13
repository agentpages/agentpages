import { refusal } from "./refusal.js";

type Answer = (request: Request) => Response | Promise<Response>;

export interface Route {
  /** What the log calls it. */
  name: string;
  answer: Answer;
  /** Whether it passes its requests on to the Store, which keeps the record of each that it answers. */
  isPassedOn?: true;
}

/** What one origin serves. */
export interface Site {
  /** The headers of every response that does not set its own. */
  headers: Record<string, string>;
  route: (request: Request) => Route;
}

const wrongHost = (origin: string, requested: string): string =>
  `This server answers at ${origin}, and this request is for ${requested}. Open ${origin}. Behind a proxy, the origin of the server is the address people open, and the proxy passes on the Host header as it came.\n`;

/** What any host serves that the deployment at `origin` does not have: what to change. */
export const elsewhere = (origin: string): Site => ({
  headers: { "x-content-type-options": "nosniff", "cache-control": "no-store" },
  route: () => ({ name: "elsewhere", answer: ({ url }) => new Response(wrongHost(origin, new URL(url).origin), { status: 403 }) }),
});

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
    const { method, ...route } = found;
    return request.method === method ? route : { name: route.name, answer: () => refusal(405, { allow: method }) };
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
