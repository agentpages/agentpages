import type { SchemaCompiler } from "./compiler.js";
import type { Ids } from "./ids.js";
import type { RateLimiter } from "./limiter.js";
import type { Logger } from "./logger.js";
import type { Renderer } from "./renderer.js";
import type { Timers } from "@agentpages/protocol";
import type { Clock, Storage, Wake } from "@agentpages/storage";

/** Everything a Store needs from the outside. */
export interface Ports {
  storage: Storage;
  /** How every process over `storage` learns of what another changed. */
  wake: Wake;
  clock: Clock;
  timers: Timers;
  ids: Ids;
  logger: Logger;
  limiter: RateLimiter;
  compiler: SchemaCompiler;
  /** What renders pages. A Store without one does not advertise `render`. */
  renderer?: Renderer;
}
