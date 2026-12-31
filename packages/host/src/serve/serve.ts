import { type Cancel, createPeer, NOTIFICATION_SCHEMAS, type NotificationName, type Peer, type PeerHandlers, type TeardownParams, UI_INITIALIZED, UI_TEARDOWN, validate, type ViewThreads } from "@agentpages/protocol";
import type { HostEvent } from "../types.js";
import { startPoll } from "../heads/poll.js";
import { createAttendance } from "../presence/attendance.js";
import { startPings } from "../liveness/ping.js";
import type { HostPorts, Mounted, Serving } from "../types.js";
import { askingView } from "./asking.js";
import { type FrameViews, framesOf } from "./frames.js";
import { answering } from "./requests.js";

const COMMITTED: NotificationName = "agentpages/state/committed";

const SET = "agentpages/presence/set";

const OTHERS: NotificationName = "agentpages/presence/others";

const TEARDOWN: TeardownParams = { reason: "closed" };

interface View {
  isInitialized: boolean;
  isResponsive: boolean;
  stopPings: Cancel;
  closed?: Promise<void>;
  /** The open threads to tell the view of, the last ones it was told or will be once initialized. */
  threads?: ViewThreads;
}

/** Section 4.8 of the spec: what the viewer chose in the view, for the shell to act on. */
const choiceOf = (method: string, params: unknown): HostEvent | undefined => {
  const composed = validate(NOTIFICATION_SCHEMAS["agentpages/comments/compose"].params, params);
  const selected = validate(NOTIFICATION_SCHEMAS["agentpages/comments/select"].params, params);
  if (method === "agentpages/comments/compose" && composed.ok) return { kind: "compose", ...composed.value };
  return method === "agentpages/comments/select" && selected.ok ? { kind: "select", ...selected.value } : undefined;
};

const THREADS: NotificationName = "agentpages/view/threads";

/** What the view hears from its host: the notification it sent, and what the viewer chose in it. */
const hearing = ({ on, begin, frames, setPresence }: { on: Serving["on"]; begin: () => void; frames: FrameViews | undefined; setPresence: (data: Record<string, unknown>) => void }): PeerHandlers["notification"] => (message) => {
  const { method, params } = message;
  if (method === UI_INITIALIZED) begin();
  const choice = choiceOf(method, params);
  if (choice !== undefined) on(choice);
  const set = validate(NOTIFICATION_SCHEMAS[SET].params, params);
  if (method === SET && set.ok) setPresence(set.value.data);
  frames?.hear(message);
};

const framing = (serving: Serving, { ports, peer }: { ports: HostPorts; peer: () => Peer }): FrameViews | undefined => {
  const { open } = serving;
  return open && framesOf({ serving: { ...serving, open }, ports, peer, serve });
};

/** Tells the view something, once it is ready to hear it. */
const speaker =
  (peer: Peer, view: View) =>
  (method: NotificationName) =>
  (params: unknown): void => {
    if (view.isInitialized) peer.notify({ method, params });
  };

const unresponsive = (view: View, on: Serving["on"]) => (): void => {
  view.isResponsive = false;
  on({ kind: "unresponsive" });
};

/** Serves one view of one page for one viewer over `ports`, until closed. */
export const serve = (serving: Serving, ports: HostPorts): Mounted => {
  const { capability, on } = serving;
  const { requestTimeoutMs: timeoutMs } = capability.limits;
  const view: View = { isInitialized: false, isResponsive: true, stopPings: () => {} };
  const tell = (): void => {
    if (view.isInitialized && view.threads !== undefined) peer.notify({ method: THREADS, params: view.threads });
  };
  const begin = (): void => {
    if (view.isInitialized) return;
    view.isInitialized = true;
    view.stopPings = startPings({ peer, timers: ports.timers, timeoutMs, lost: unresponsive(view, on) });
    tell();
    beginAsking();
    attendance.begin();
  };
  const frames = framing(serving, { ports, peer: () => peer });
  const peer = createPeer(ports, {
    request: answering(serving, { ...ports, ...(frames && { frame: frames.request }) }),
    notification: hearing({ on, begin, frames, setPresence: (data) => { if (view.isInitialized) attendance.set(data); } }),
  });
  const { begin: beginAsking, ...asking } = askingView(peer, timeoutMs);
  const say = speaker(peer, view);
  const attendance = createAttendance([serving, ports], say(OTHERS));
  const hearsCommits = (): boolean => capability.state?.liveChanges === true && view.isInitialized;
  const stopPoll = startPoll([serving, ports], { view: { live: hearsCommits, send: say(COMMITTED) }, attendance });
  const close = async (): Promise<void> => {
    stopPoll();
    view.stopPings();
    await frames?.close();
    if (view.isInitialized && view.isResponsive) await peer.request({ method: UI_TEARDOWN, params: TEARDOWN, timeoutMs });
    peer.close();
  };
  return {
    threads: (threads) => { view.threads = threads; tell(); },
    ...asking,
    close: () => (view.closed ??= close()),
  };
};
