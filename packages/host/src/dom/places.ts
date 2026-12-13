import type { Places } from "../types.js";

/** A browser opens 6 connections to an origin over HTTP/1.1. */
const NAMES = ["agentpages/held/1", "agentpages/held/2", "agentpages/held/3"];

const placeIn =
  ([name, ...others]: string[]): Places =>
  (run) =>
    name === undefined ? run(false) : navigator.locks.request(name, { ifAvailable: true }, (lock) => (lock === null ? placeIn(others)(run) : run(true)));

/** Places that every tab and window of this origin shares. A tab that closes gives its place back. */
export const browserPlaces: Places = placeIn(NAMES);
