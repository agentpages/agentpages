import { type Cancel, createPeer, NOTIFICATION_SCHEMAS, type NotificationName, type JsonObject, type Peer, type TeardownParams, UI_INITIALIZED, UI_TEARDOWN, validate } from "@agentpages/protocol";
import { startPoll } from "../heads/poll.js";
import { createAttendance } from "../presence/attendance.js";
import { startPings } from "../liveness/ping.js";
import type { HostPorts, Mounted, Serving } from "../types.js";
import { answering } from "./requests.js";

const COMMITTED: NotificationName = "agentpages/state/committed";

const SET = "agentpages/presence/set";

const OTHERS: NotificationName = "agentpages/presence/others";

const TEARDOWN: TeardownParams = { reason: "closed" };

interface View {
  status: "connecting" | "ready" | "unresponsive";
  stopPings: Cancel;
  closed?: Promise<void>;
}

/** What a notification says that the view shows the others. Nothing when it is another one. */
const setIn = ({ method, params }: { method: string; params: unknown }): JsonObject | undefined => {
  const set = validate(NOTIFICATION_SCHEMAS[SET].params, params);
  return method === SET && set.ok ? set.value.data : undefined;
};

const isReady = ({ status }: View): boolean => status !== "connecting";

/** Tells the view something, once it is ready to hear it. */
const speaker =
  (peer: Peer, view: View) =>
  (method: NotificationName) =>
  (params: unknown): void => {
    if (isReady(view)) peer.notify({ method, params });
  };

/** Serves one view of one page for one viewer over `ports`, until closed. */
export const serve = (serving: Serving, ports: HostPorts): Mounted => {
  const { capability, on } = serving;
  const { requestTimeoutMs: timeoutMs } = capability.limits;
  const view: View = { status: "connecting", stopPings: () => {} };
  const lost = (): void => {
    view.status = "unresponsive";
    on({ kind: "unresponsive" });
  };
  const begin = (): void => {
    if (view.status !== "connecting") return;
    view.status = "ready";
    view.stopPings = startPings({ peer, timers: ports.timers, timeoutMs, lost });
    attendance.begin();
  };
  const peer = createPeer(ports, {
    request: answering(serving, ports),
    notification: (message) => {
      if (message.method === UI_INITIALIZED) begin();
      const data = setIn(message);
      if (data !== undefined && isReady(view)) attendance.set(data);
    },
  });
  const say = speaker(peer, view);
  const attendance = createAttendance([serving, ports], say(OTHERS));
  const hearsCommits = (): boolean => capability.state?.liveChanges === true && isReady(view);
  const stopPoll = startPoll([serving, ports], { view: { live: hearsCommits, send: say(COMMITTED) }, attendance });
  const close = async (): Promise<void> => {
    stopPoll();
    view.stopPings();
    if (view.status === "ready") await peer.request({ method: UI_TEARDOWN, params: TEARDOWN, timeoutMs });
    peer.close();
  };
  return {
    close: () => {
      view.closed ??= close();
      return view.closed;
    },
  };
};
