import type { FrameMessage, HostCapability, Peer, Present, ViewThreads } from "@agentpages/protocol";
import { createFiles } from "../files/files.js";
import { createFrames } from "../frames/frames.js";
import { createIdentity } from "../identity/identity.js";
import { linkOpener } from "../links/open.js";
import type { CallPage } from "../page/call.js";
import { createPresence } from "../presence/presence.js";
import type { Requests } from "../requests/ask.js";
import { createThreads } from "../threads/threads.js";
import type { Client, ClientPorts } from "./types.js";

/** What connects the optional features of a client to the host. */
export interface FeatureDeps {
  capability: HostCapability;
  opensLinks: boolean;
  peer: Peer;
  requests: Requests;
  call: CallPage;
  opId: ClientPorts["opId"];
}

export interface FeatureEvents {
  threads: (threads: ViewThreads) => void;
  received: (message: FrameMessage) => void;
  others: (others: Present[]) => void;
}

export interface Features {
  client: Omit<Client, "capability" | "state" | "threads">;
  threads: Client["threads"];
  events: FeatureEvents;
}

/** The optional features of a client, and the session callbacks that feed them. */
export const featuresOf = ({ capability, opensLinks, peer, requests, call, opId }: FeatureDeps): Features => {
  const threads = createThreads({ peer, call });
  const frames = createFrames({ requests, peer });
  const { others, ...attended } = capability.presence === undefined ? { others: () => {} } : createPresence({ peer, call, limits: capability.presence });
  const client: Omit<Client, "capability" | "state" | "threads"> = {
    ...(capability.identity === undefined ? {} : { identity: createIdentity(requests) }),
    ...(capability.files === undefined ? {} : { files: createFiles({ requests, opId }) }),
    ...(capability.frames === undefined ? {} : { frames: { open: (url: string) => frames.open(url) } }),
    ...attended,
    ...(opensLinks ? { openLink: linkOpener(peer, capability.limits.requestTimeoutMs) } : {}),
  };
  return { client, threads: threads.threads, events: { threads: threads.told, received: frames.received, others } };
};
