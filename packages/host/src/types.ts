import type { Answer, Capability, HostRequest, Inspection, Port, Printout, Timers, ViewerAccess, ViewPrintParams, ViewRequest } from "@agentpages/protocol";

/** The way to the Store, for one viewer. Neither function rejects: a transport failure is `Unavailable`. */
export interface StoreLink {
  /** A host operation for the viewer. */
  host(request: HostRequest): Promise<Answer>;
  /** A method the view called. */
  view(request: ViewRequest): Promise<Answer>;
}

/** What the shell around a view must act on. */
export type HostEvent =
  | { kind: "version"; version: number }
  | { kind: "closed"; error: "NotFound" | "Forbidden" }
  | { kind: "comments"; comments: number }
  | { kind: "unresponsive" }
  | { kind: "link"; url: string };

export interface Serving {
  /** The link the viewer presented. Sent to the Store, never to the view. */
  url: string;
  /** The version the view shows. */
  version: number;
  /** The capability of the Store. */
  capability: Capability;
  /** What the viewer may do to the page. The view is told once, as it starts. */
  access: ViewerAccess;
  link: StoreLink;
  /**
   * `version`: mount the new version. `closed`: close the view. `comments`, which follows the first heads too: list
   * the threads. `unresponsive`: offer a reload. `link`: the view asks to open this `https:`, `http:` or `mailto:` URL;
   * open it only if the viewer has just clicked, and with no opener. After `version` or `closed` the host no longer
   * asks the Store for changes.
   */
  on: (event: HostEvent) => void;
  /** How long the host waits between two `pages_heads`, at least. Default 1000. */
  intervalMs?: number;
}

export interface HostPorts {
  /** The channel to the view. */
  port: Port;
  timers: Timers;
  /** A new id of section 2.1 of the spec on every call: a `requestId`, or the `id` of a request to the view. */
  id: () => string;
  /** A number from 0 to 1, 1 excluded. */
  random: () => number;
}

export interface Mounted {
  /**
   * Asks the view to show these parts of the page one after the other, and to say what looks wrong on each. It waits for
   * the view to be initialized, and then `requestTimeoutMs` for the answer. Nothing when the view has no parts, or gives
   * no answer that is one. Ask one view once at a time.
   */
  inspect(parts: string[]): Promise<Inspection | undefined>;
  /** Asks the view to lay the page out for a file, as `inspect` asks it for a report. The view shows nothing else from then on. */
  print(asked: ViewPrintParams): Promise<Printout | undefined>;
  /**
   * Stops asking the Store, sends `ui/resource-teardown` to a view that is initialized and responsive, waits for its
   * answer at most `requestTimeoutMs`, then stops listening. A second call does nothing more.
   */
  close(): Promise<void>;
}
