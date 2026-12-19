import type { HostCapability, Methods, Port, Timers } from "@agentpages/protocol";
import type { Files } from "../files/files.js";
import type { Frames } from "../frames/frames.js";
import type { Identity } from "../identity/identity.js";
import type { PresenceOf } from "../presence/presence.js";
import type { State } from "../state/types.js";
import type { Threads } from "../threads/threads.js";

/** Everything a client needs from outside itself. `browserPorts` makes them for a page in an iframe. */
export interface ClientPorts {
  port: Port;
  timers: Timers;
  clock: { now(): number };
  /** A number from 0 to 1, 1 excluded. */
  random: () => number;
  /** A new UUID for every call (section 2.1). */
  opId: () => string;
  /** Takes what a callback of the page threw, so the page's own error handling sees it. */
  report: (error: unknown) => void;
}

export interface Client {
  /** What the host advertises. */
  readonly capability: HostCapability;
  /** Present exactly when the host advertises the feature (EXT-3). */
  readonly state?: State;
  readonly identity?: Identity;
  readonly files?: Files;
  /** The threads on the page's words, which a host that shows threads tells the view of. */
  readonly threads: Threads;
  readonly frames?: Frames;
  readonly presence?: PresenceOf;
  /**
   * Asks the host to open a web or mail address, when the viewer clicks. Resolves with whether the host took it.
   * Present exactly when the host opens links.
   */
  readonly openLink?: (url: string) => Promise<boolean>;
}

/** What a view does when its host asks it to (section 4.5). The host is told that the view has no method that is not here. */
export interface ViewHandlers {
  print?: (params: Methods["agentpages/view/print"]["params"]) => Promise<Methods["agentpages/view/print"]["result"]>;
  inspect?: (params: Methods["agentpages/view/inspect"]["params"]) => Promise<Methods["agentpages/view/inspect"]["result"]>;
  export?: (params: Methods["agentpages/view/export"]["params"]) => Promise<Methods["agentpages/view/export"]["result"]>;
}
