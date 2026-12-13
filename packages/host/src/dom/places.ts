import type { Places } from "../types.js";

/** A browser opens 6 connections to an origin over HTTP/1.1. */
const PLACES = [1, 2, 3];

const placeIn =
  ([place, ...others]: number[]): Places =>
  (run) =>
    place === undefined ? run(false) : navigator.locks.request(`agentpages/held/${place}`, { ifAvailable: true }, (lock) => (lock === null ? placeIn(others)(run) : run(true)));

/** Places that every tab and window of this origin shares. A tab that closes gives its place back. */
export const browserPlaces: Places = placeIn(PLACES);
