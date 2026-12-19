import type { SchemaCompiler } from "./compiler.js";
import type { Ids } from "./ids.js";
import type { RateLimiter } from "./limiter.js";
import type { Logger } from "./logger.js";
import type { Presences } from "./presences.js";
import type { DeckEditor, LiveModel } from "@agentpages/protocol";
import type { Renderer } from "./renderer.js";
import type { Timers } from "@agentpages/protocol";
import type { Clock, Storage, Wake } from "@agentpages/storage";

/** Everything a Store needs from the outside. */
export interface Ports {
  storage: Storage;
  /** How every process over `storage` learns of what another changed. */
  wake: Wake;
  /** Which views of a page are present, for a Store that advertises `presence`. */
  presences: Presences;
  clock: Clock;
  timers: Timers;
  ids: Ids;
  logger: Logger;
  limiter: RateLimiter;
  compiler: SchemaCompiler;
  /** The models of live collections, by the names a type declares them under. */
  models: ReadonlyMap<string, LiveModel>;
  /** Who edits and reads decks. A Store that has the models of decks has one. */
  decks?: DeckEditor;
  /** What renders pages. A Store without one does not advertise `render`. */
  renderer?: Renderer;
}
