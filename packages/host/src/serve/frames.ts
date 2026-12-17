import { type Cancel, failure, NOTIFICATION_SCHEMAS, type Peer, type Served, toJsonRpcError, validate, type FramesOpenResult } from "@agentpages/protocol";
import type { FrameOpening, HostPorts, Mounted, Serving } from "../types.js";

/** The method a view opens a frame with. */
export const FRAME = "agentpages/frames/open";

const SEND = "agentpages/frames/send";

const RECEIVE = "agentpages/frames/receive";

/** A port that takes whatever it is given: the view in a frame checks what it hears. */
interface Wire {
  post(message: unknown): void;
  listen(receive: (data: unknown) => void): Cancel;
}

type Listeners = Set<(data: unknown) => void>;

const end = (mine: Listeners, theirs: Listeners): Wire => ({
  post: (message) => {
    for (const receive of theirs) queueMicrotask(() => { receive(message); });
  },
  listen: (receive) => {
    mine.add(receive);
    return () => {
      mine.delete(receive);
    };
  },
});

/** Two ends of a channel in this window: what one posts, the other hears, a moment later. */
const channel = (): [Wire, Wire] => {
  const [one, other]: [Listeners, Listeners] = [new Set(), new Set()];
  return [end(one, other), end(other, one)];
};

interface Framing {
  serving: Serving & { open: NonNullable<Serving["open"]> };
  ports: HostPorts;
  peer: () => Peer;
  serve: (serving: Serving, ports: HostPorts) => Mounted;
}

const refused = (requestId: string, opened: Extract<FrameOpening, { error: string }>): Served => ({
  error: toJsonRpcError(failure({ error: opened.error, requestId, message: opened.error === "NotFound" ? "This page no longer exists." : "This page is not shared with you, or its link no longer works." })),
});

/**
 * The frames of one view: each a page opened by its link for the same viewer and served as a view of its own, without
 * frames, over the messages that the view passes along.
 */
export interface FrameViews {
  request: (params: { url: string }) => Promise<Served>;
  hear: (message: { method: string; params: unknown }) => void;
  close: () => Promise<unknown>;
}

export const framesOf = ({ serving, ports, peer, serve }: Framing): FrameViews => {
  const open = new Map<string, { near: Wire; mounted: Mounted }>();
  const begin = async (url: string): Promise<Served> => {
    const opened = await serving.open(url);
    if ("error" in opened) return refused(ports.id(), opened);
    const [far, near] = channel();
    const frame = ports.id();
    const { open: _open, ...served } = serving;
    const mounted = serve({ ...served, url, version: opened.page.version, access: opened.access, on: (event) => { if (event.kind === "link") serving.on(event); } }, { ...ports, port: far });
    near.listen((message) => { peer().notify({ method: RECEIVE, params: { frame, message } }); });
    open.set(frame, { near, mounted });
    const result: FramesOpenResult = { frame, src: opened.src, title: opened.page.title, access: opened.page.access };
    return { result };
  };
  return {
    request: ({ url }) => begin(url),
    hear: ({ method, params }) => {
      const sent = method === SEND ? validate(NOTIFICATION_SCHEMAS[SEND].params, params) : undefined;
      if (sent?.ok === true) open.get(sent.value.frame)?.near.post(sent.value.message);
    },
    close: () => Promise.all([...open.values()].map(({ mounted }) => mounted.close())),
  };
};
