import type { CommentsCompose, CommentsSelect, ViewThreads } from "../comments/notices.js";
import type { Feature } from "../extension/constants.js";
import type { ConvertMethods, DownloadMethods } from "../convert/methods.js";
import type { FilesMethods } from "../files/methods.js";
import type { FrameMessage, FramesMethods } from "../frames/methods.js";
import type { IdentityMethods } from "../identity/methods.js";
import type { PresenceOthersParams, PresenceSetParams } from "../presence/types.js";
import type { StateMethods } from "../state/methods.js";
import type { Committed } from "../state/types.js";
import type { ViewMethods } from "../view/methods.js";

/** Every request of the view extension, in either direction. */
export interface Methods extends StateMethods, IdentityMethods, FilesMethods, ConvertMethods, DownloadMethods, ViewMethods, FramesMethods {}

export type MethodName = keyof Methods;

export interface Notifications {
  "agentpages/state/committed": { params: Committed };
  "agentpages/frames/send": { params: FrameMessage };
  "agentpages/frames/receive": { params: FrameMessage };
  "agentpages/view/threads": { params: ViewThreads };
  "agentpages/comments/compose": { params: CommentsCompose };
  "agentpages/comments/select": { params: CommentsSelect };
  "agentpages/presence/set": { params: PresenceSetParams };
  "agentpages/presence/others": { params: PresenceOthersParams };
}

export type NotificationName = keyof Notifications;

/** Which feature a message belongs to, if any, and which side receives it. */
export interface MethodRoute {
  readonly feature: Feature | null;
  readonly to: "host" | "view";
}

export type Mutates<Params> = Params extends { opId: string } ? true : false;

export interface MethodInfo<M extends MethodName> extends MethodRoute {
  readonly mutates: Mutates<Methods[M]["params"]>;
}

export const METHODS: { readonly [M in MethodName]: MethodInfo<M> } = {
  "agentpages/state/get": { feature: "state", to: "host", mutates: false },
  "agentpages/state/list": { feature: "state", to: "host", mutates: false },
  "agentpages/state/commit": { feature: "state", to: "host", mutates: true },
  "agentpages/state/commits": { feature: "state", to: "host", mutates: false },
  "agentpages/state/history": { feature: "state", to: "host", mutates: false },
  "agentpages/identity/get": { feature: "identity", to: "host", mutates: false },
  "agentpages/files/put": { feature: "files", to: "host", mutates: true },
  "agentpages/files/get": { feature: "files", to: "host", mutates: false },
  "agentpages/files/list": { feature: "files", to: "host", mutates: false },
  "agentpages/files/delete": { feature: "files", to: "host", mutates: true },
  "agentpages/pages/export": { feature: null, to: "host", mutates: true },
  "agentpages/doc/import": { feature: null, to: "host", mutates: true },
  "agentpages/pages/download": { feature: null, to: "host", mutates: false },
  "agentpages/view/reveal": { feature: null, to: "view", mutates: false },
  "agentpages/view/inspect": { feature: null, to: "view", mutates: false },
  "agentpages/view/print": { feature: null, to: "view", mutates: false },
  "agentpages/view/export": { feature: null, to: "view", mutates: false },
  "agentpages/frames/open": { feature: "frames", to: "host", mutates: false },
};

export const NOTIFICATIONS: { readonly [N in NotificationName]: MethodRoute } = {
  "agentpages/state/committed": { feature: "state", to: "view" },
  "agentpages/frames/send": { feature: "frames", to: "host" },
  "agentpages/frames/receive": { feature: "frames", to: "view" },
  "agentpages/view/threads": { feature: null, to: "view" },
  "agentpages/comments/compose": { feature: null, to: "host" },
  "agentpages/comments/select": { feature: null, to: "host" },
  "agentpages/presence/set": { feature: "presence", to: "host" },
  "agentpages/presence/others": { feature: "presence", to: "view" },
};
