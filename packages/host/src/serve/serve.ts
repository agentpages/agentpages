import { type Cancel, createPeer, NOTIFICATION_SCHEMAS, type NotificationName, type Peer, type TeardownParams, UI_INITIALIZED, UI_TEARDOWN, validate } from "@agentpages/protocol";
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
}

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

/** Serves one view of one page for one viewer over `ports`, until closed. */
export const serve = (serving: Serving, ports: HostPorts): Mounted => {
  const { capability, on } = serving;
  const { requestTimeoutMs: timeoutMs } = capability.limits;
  const view: View = { isInitialized: false, isResponsive: true, stopPings: () => {} };
  const lost = (): void => {
    view.isResponsive = false;
    on({ kind: "unresponsive" });
  };
  const begin = (): void => {
    if (view.isInitialized) return;
    view.isInitialized = true;
    beginAsking();
    view.stopPings = startPings({ peer, timers: ports.timers, timeoutMs, lost });
    attendance.begin();
  };
  const frames = framing(serving, { ports, peer: () => peer });
  const peer = createPeer(ports, {
    request: answering(serving, { ...ports, ...(frames && { frame: frames.request }) }),
    notification: (message) => {
      if (message.method === UI_INITIALIZED) begin();
      frames?.hear(message);
      const set = validate(NOTIFICATION_SCHEMAS[SET].params, message.params);
      if (message.method === SET && set.ok && view.isInitialized) attendance.set(set.value.data);
    },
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
  return { ...asking, close: () => (view.closed ??= close()) };
};
