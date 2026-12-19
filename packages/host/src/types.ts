import type { Answer, Cancel, Capability, CommentsCompose, HostRequest, Inspection, PageInfo, Port, Printout, Timers, ViewerAccess, ViewExportParams, ViewExportResult, ViewPrintParams, ViewRequest, ViewThreads } from "@agentpages/protocol";

/** The way to the Store, for one viewer. Neither function rejects: a transport failure is `Unavailable`. */
export interface StoreLink {
  /** A host operation for the viewer. `signal` is aborted when the host no longer waits for the answer, which then says nothing. */
  host(request: HostRequest, signal?: AbortSignal): Promise<Answer>;
  /** A method the view called. */
  view(request: ViewRequest): Promise<Answer>;
}

/** What the shell around a view must act on. */
export type HostEvent =
  | { kind: "version"; version: number }
  | { kind: "closed"; error: "NotFound" | "Forbidden" }
  | { kind: "comments"; comments: number }
  | { kind: "unresponsive" }
  | ({ kind: "compose" } & CommentsCompose)
  | { kind: "select"; threadId: string }
  | { kind: "link"; url: string };

/** A page opened by its link to be shown in a frame of a view, with what the viewer may do to it, or why it could not be. */
export type FrameOpening = { page: Pick<PageInfo, "title" | "access" | "version">; access: ViewerAccess; src: string } | { error: "NotFound" | "Forbidden" | "Unavailable" };

export interface Serving {
  /** The link the viewer presented. Sent to the Store, never to the view. */
  url: string;
  /** A UUID for what the viewer has open here. Keep it when another version of the page takes the place of this one: to the others it is one view. */
  viewId: string;
  /** The version the view shows. */
  version: number;
  /** The capability of the Store. */
  capability: Capability;
  /** What the viewer may do to the page. The view is told once, as it starts. */
  access: ViewerAccess;
  link: StoreLink;
  /**
   * `version`: mount the new version. `closed`: close the view. `comments`, which follows the first heads too: list
   * the threads. `unresponsive`: offer a reload. `compose`: let the viewer write a comment on those letters. `select`:
   * show that thread. `link`: the view asks to open this `https:`, `http:` or `mailto:` URL; open it only if the viewer
   * has just clicked, and with no opener. After `version` or `closed` the host no longer asks the Store for changes.
   */
  on: (event: HostEvent) => void;
  /** Opens a page by its link for the same viewer, to be shown in a frame of the view. Without it, a view has no frames. */
  open?: (url: string) => Promise<FrameOpening>;
}

/** Whether the viewer can see the page. */
export interface Sight {
  isVisible(): boolean;
  /** Calls `changed` each time that changes, until cancelled. */
  watch(changed: () => void): Cancel;
}

/** Calls `run` with whether this host may have its Store hold a request now, and keeps its place until `run` is done (HOST-20). */
export type Places = <T>(run: (hasPlace: boolean) => Promise<T>) => Promise<T>;

export interface HostPorts {
  /** The channel to the view. */
  port: Port;
  timers: Timers;
  /** Milliseconds that only go up. */
  now: () => number;
  sight: Sight;
  places: Places;
  /** A new UUID on every call, as section 2.1 of the spec writes one: a `requestId`, or the `id` of a request to the view. */
  id: () => string;
  /** A number from 0 to 1, 1 excluded. */
  random: () => number;
}

export interface Mounted {
  /** Tells the view which threads on its words are open, once it is initialized and whenever this is called again. */
  threads(threads: ViewThreads): void;
  /**
   * Asks the view to show these parts of the page one after the other, and to say what looks wrong on each. It waits for
   * the view to be initialized, and then `requestTimeoutMs` for the answer. Nothing when the view has no parts, or gives
   * no answer that is one. Ask one view once at a time.
   */
  inspect(parts: string[]): Promise<Inspection | undefined>;
  /** Asks the view to lay the page out for a file, as `inspect` asks it for a report. The view shows nothing else from then on. */
  print(asked: ViewPrintParams): Promise<Printout | undefined>;
  /** Asks the view to make a file of the page in a format of its type, as `inspect` asks it for a report. */
  export(asked: ViewExportParams): Promise<ViewExportResult | undefined>;
  /**
   * Stops asking the Store, sends `ui/resource-teardown` to a view that is initialized and responsive, waits for its
   * answer at most `requestTimeoutMs`, then stops listening. A second call does nothing more.
   */
  close(): Promise<void>;
}
