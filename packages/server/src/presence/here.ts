import type { Here } from "@agentpages/protocol";
import type { Presences, Onlooker } from "../ports/presences.js";

const LEAST_PACE_MS = 50;

/** So a page costs the Store as many requests a second with many views as with a few (HOST-23). */
const PACE_MS_PER_VIEW = 10;

/** What a host is told of the other views of the page it shows. */
export const hereAt = (presences: Presences, seat: Onlooker): Here => {
  const seen = presences.read(seat);
  return { ...seen, nextMs: Math.max(LEAST_PACE_MS, PACE_MS_PER_VIEW * (seen.others.length + 1)) };
};
