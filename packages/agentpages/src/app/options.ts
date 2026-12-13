import type { RenderProcess } from "@agentpages/renderer";
import type { HoldLimits, Presences, RateLimiter, StoreConfig } from "@agentpages/server";
import type { Clock, Storage, Wake } from "@agentpages/storage";
import type { Authenticator } from "../auth/authenticator.js";
import type { Assets } from "../main/documents.js";
import type { SeededType } from "../types/seed.js";
import type { AppLogger } from "./log.js";

export interface Options {
  storage: Storage;
  /** How every process over `storage` learns of what another changed. One process alone needs `createMemoryWake()`. */
  wake: Wake;
  /** Which views are open now, over every process that answers for the same pages. One process alone needs `createMemoryPresences`. */
  presences: Presences;
  /** Where browsers and agents reach the server, such as `https://pages.example`. Each page is served from a subdomain of it. */
  origin: string;
  /** What every secret of the server is made from: at least 32 characters that nobody can guess. */
  key: string;
  /** Says who each request is from. */
  authenticator: Authenticator;
  /** The limits and the features of the Store, such as `CAPABILITY`. */
  capability: StoreConfig["capability"];
  /** How many pages that are open wait for a change at a time, such as `HOLD_LIMITS`. */
  holds: HoldLimits;
  limiter: RateLimiter;
  clock: Clock;
  logger: AppLogger;
  assets: Assets;
  /** The types every agent can use. `open` publishes those that are missing or changed. */
  types: readonly SeededType[];
  /** Starts the process that takes one picture of a page. Without it agents cannot see their pages. */
  startBrowser?: () => RenderProcess;
}

export interface App {
  /** Answers an HTTP request. It never rejects. */
  fetch(request: Request): Promise<Response>;
  /** Clears some of what is past its retention, and resolves with how much: call it again until that is 0. */
  sweep(): Promise<number>;
  /** Answers every request that waits for a change, and ends the picture that is being taken. It holds and takes no other. */
  close(): Promise<void>;
}
