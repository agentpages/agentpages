import type { RenderProcess } from "@agentpages/renderer";
import type { Clock, Storage } from "@agentpages/storage";
import type { Secrets } from "../auth/secrets.js";
import type { Assets } from "../main/documents.js";
import type { SeededType } from "../types/seed.js";
import type { AppLogger } from "./log.js";

export interface Options {
  storage: Storage;
  /** Scheme, host and port with no path, such as `http://localhost:4747`. Each page is served from a subdomain of it. */
  origin: string;
  secrets: Secrets;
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
