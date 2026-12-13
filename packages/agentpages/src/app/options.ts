import type { RenderProcess } from "@agentpages/renderer";
import type { RateLimiter, StoreConfig } from "@agentpages/server";
import type { Clock, Storage } from "@agentpages/storage";
import type { Authenticator } from "../auth/authenticator.js";
import type { Assets } from "../main/documents.js";
import type { SeededType } from "../types/seed.js";
import type { AppLogger } from "./log.js";

export interface Options {
  storage: Storage;
  /** Where browsers and agents reach the server, such as `https://pages.example`. Each page is served from a subdomain of it. */
  origin: string;
  /** What every secret of the server is made from: at least 32 characters that nobody can guess. */
  key: string;
  /** Says who each request is from. */
  authenticator: Authenticator;
  /** The limits and the features of the Store, such as `CAPABILITY`. */
  capability: StoreConfig["capability"];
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
  /** Ends the picture that is being taken, and takes no other. */
  close(): Promise<void>;
}
