import type { Clock } from "@agentpages/storage";
import { refusal } from "../http/refusal.js";
import { dressed, type Route, type Site } from "../http/site.js";
import { type AppLogger, causeOf, type HttpRecord } from "./log.js";

interface Serving {
  clock: Clock;
  logger: AppLogger;
  siteOf: (request: Request) => Site;
}

interface Served {
  response: Response;
  cause?: string;
}

/** What a route answers. One that fails answers 500 and says nothing of why. */
const served = async ({ answer }: Route, request: Request): Promise<Served> => {
  try {
    return { response: await answer(request) };
  } catch (error) {
    return { response: refusal(500), cause: causeOf(error) };
  }
};

/** Section 7.7 of the spec: a record that cannot be written is lost, and the answer stays what it was. */
const write = (logger: AppLogger, record: HttpRecord): void => {
  try {
    logger.log(record);
  } catch {}
};

/** Whether the Store has the record of a request. */
const isRecorded = ({ isPassedOn }: Route, { status }: Response): boolean => isPassedOn === true && status === 200;

/** Answers HTTP requests, and writes one log record for each that the Store has none of. */
export const serving =
  ({ clock, logger, siteOf }: Serving) =>
  async (request: Request): Promise<Response> => {
    const started = clock.now();
    const site = siteOf(request);
    const route = site.route(request);
    const { response, ...failed } = await served(route, request);
    if (isRecorded(route, response)) return dressed(response, site);
    write(logger, {
      at: new Date(started).toISOString(),
      source: "http",
      route: route.name,
      status: response.status,
      durationMs: clock.now() - started,
      ...failed,
    });
    return dressed(response, site);
  };
