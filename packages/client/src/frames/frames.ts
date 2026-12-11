import type { Cancel, FrameMessage, Peer, FramesOpenResult } from "@agentpages/protocol";
import type { Requests } from "../requests/ask.js";
import { mapped } from "../requests/outcomes.js";
import type { CallResult } from "../requests/types.js";

/** The messages of the view in a frame: what it posts goes to `send`, and what `listen` hears is posted to it. */
export interface FrameChannel {
  send(message: unknown): void;
  listen(receive: (message: unknown) => void): Cancel;
}

export interface Frames {
  /** Opens a page by its link, as the viewer, to be shown in a frame: where it loads from, its title and access, and its messages. */
  open(url: string): Promise<CallResult<Omit<FramesOpenResult, "frame"> & { channel: FrameChannel }>>;
}

/** The frames of a view, and what it hears for them. */
export const createFrames = ({ requests, peer }: { requests: Requests; peer: Peer }): Frames & { received: (message: FrameMessage) => void } => {
  const listeners = new Map<string, Set<(message: unknown) => void>>();
  const channelOf = (frame: string): FrameChannel => ({
    send: (message) => {
      peer.notify({ method: "agentpages/frames/send", params: { frame, message } });
    },
    listen: (receive) => {
      const heard = listeners.get(frame) ?? new Set();
      listeners.set(frame, heard.add(receive));
      return () => {
        heard.delete(receive);
      };
    },
  });
  return {
    open: async (url) => mapped(await requests.ask({ method: "agentpages/frames/open", params: { url } }), ({ frame, ...opened }) => ({ ...opened, channel: channelOf(frame) })),
    received: ({ frame, message }) => {
      for (const receive of listeners.get(frame) ?? []) receive(message);
    },
  };
};
