import type { HostEvent, StoreLink } from "@agentpages/host";
import type { Answer, Capability, CommentsCompose, McpUiPermissions, PageInfo, Reaction, Thread, ViewerAccess, ViewThreads } from "@agentpages/protocol";

/** The host's `StoreLink`, and the way to open a page. No function rejects: a transport failure is `Unavailable`. */
export interface ShellLink extends StoreLink {
  /**
   * Opens the page at `url` for the viewer. The result holds the page's `PageInfo` as `page`, the frame's `src`, the
   * `permissions` of the version, if it has any, as `visitor` whether the viewer is a `viewer` or `anonymous`, and as
   * `viewerAccess` whether they may `read` the page or `write` it. With `within`, the origin of the frame of a view, the
   * page is for a frame inside that view.
   */
  open(request: { url: string; requestId: string; within?: string }): Promise<Answer>;
}

/** What a frame shows: one version of a page. */
export interface Framed {
  src: string;
  title: string;
  version: number;
  /** What the page may ask the browser for. */
  permissions: McpUiPermissions;
  /** What the viewer may do to the page. */
  access: ViewerAccess;
}

/** A frame with a served view in it. */
export interface Embedded {
  /** Lets the view finish, and resolves once it is served no more. The frame stays. */
  close(): Promise<void>;
  /** Takes the frame away at once. */
  remove(): void;
  /** Tells the view which threads on its words are open. */
  threads(threads: ViewThreads): void;
}

export interface ShellPorts {
  link: ShellLink;
  /** The link the viewer presented. */
  url: string;
  /** The capability of the Store. */
  capability: Capability;
  /** Resolves after `ms` milliseconds. */
  wait: (ms: number) => Promise<void>;
  /** The time, in milliseconds. */
  now: () => number;
  /** A new UUID on every call. */
  id: () => string;
  /** Puts a page on the screen and serves it. `on` hears of it until it is closed or removed. */
  embed: (framed: Framed, on: (event: HostEvent) => void) => Embedded;
  /** Opens an address in a new tab if the viewer has just clicked or typed. Returns whether it did. */
  openLink: (url: string) => boolean;
  /** Called with the new screen after every change. */
  show: (screen: Screen) => void;
}

/** What the viewer must be told in place of the page, or above it. */
export type Notice = "opening" | "reconnecting" | "private" | "not-found" | "removed" | "signed-out" | "unresponsive" | "failed";

/** What a viewer is writing: the comment that starts a thread, or the next reply in one. */
export interface Draft {
  text: string;
  /** Whether it, or the resolving of its thread, waits for an answer. */
  sending: boolean;
  /** Why the last attempt failed. */
  problem?: string;
}

export interface ThreadScreen {
  thread: Thread;
  reply: Draft;
}

export interface CommentsScreen {
  /** Whether the viewer opened the panel. */
  shown: boolean;
  /** Every thread of the page, oldest first. */
  threads: ThreadScreen[];
  /** The thread the viewer chose. */
  selected?: string;
  /** The comment that starts a thread, and the words it is on, which the viewer chose in the page. */
  start: Draft & { quote?: string };
  /** Why the threads could not be listed. */
  problem?: string;
}

export interface PageScreen extends Pick<PageInfo, "title" | "access"> {
  /** Whether the viewer is signed in. An anonymous one cannot comment. */
  signedIn: boolean;
  comments: CommentsScreen;
}

/** Everything the shell shows around the frame. */
export interface Screen {
  notice?: Notice;
  /** The page, from when it opened until it is closed to the viewer. */
  page?: PageScreen;
  /** The address that the page asked to open without the viewer's doing, for them to open or dismiss. */
  link?: string;
}

/** The draft a viewer works on: the next reply in the thread with this id, or with `null` the start of a thread. */
export type DraftTarget = string | null;

export interface Shell {
  /** Opens the page, anew if it is open: the start of the shell, and what a reload does. */
  open: () => void;
  /** Takes the page away from a viewer whose session is no longer valid. */
  signOut: () => void;
  /** Says whether the last call of the link reached the Store. */
  reach: (reached: boolean) => void;
  /** Takes the link that is shown away. */
  dismissLink: () => void;
  /** Opens the comments, or closes them. */
  toggleComments: () => void;
  /** Sets the text of a draft. */
  write: (target: DraftTarget, text: string) => void;
  /** Sends a draft, to the agent too with `toAgent`. Sent again as it is after a failure, it is the same request. */
  send: (target: DraftTarget, toAgent?: boolean) => void;
  /** Resolves a thread. */
  resolve: (threadId: string) => void;
  /** Opens a resolved thread again. */
  reopen: (threadId: string) => void;
  /** Adds the viewer's reaction to an entry, or takes it away. */
  react: (threadId: string, reaction: { entryId: string; emoji: Reaction["emoji"] }) => void;
  /** Chooses a thread, whose words the page then shows. */
  select: (threadId: string) => void;
  /** Lets the viewer comment on letters they chose in the page. Without them, the comment is on the whole page. */
  compose: (chosen?: CommentsCompose) => void;
}
