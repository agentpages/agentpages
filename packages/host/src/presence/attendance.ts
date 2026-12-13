import { type HeadsParams, type Here, type HostOperationName, type JsonObject, presenceProblem, type PresenceOthersParams, type Present } from "@agentpages/protocol";
import type { HostPorts, Serving } from "../types.js";
import { createSender, type Sender } from "./sender.js";

/** The least time between two sets while nobody else is present (HOST-24). */
const ALONE_MS = 1000;

const SET: HostOperationName = "presence_set";

/** What a host does for the presence of the view it serves. */
export interface Attendance extends Pick<Sender, "seen" | "stop"> {
  /** What a request for the heads says of the view. */
  asking: () => Pick<HeadsParams, "here"> | undefined;
  /** Takes what the Store told of the others. Returns how long after its last request the host may ask again for that alone: for ever when it was not new. */
  take: (here: Here | undefined) => number;
  /** The Store gave no heads, so the host knows of nobody. */
  lost: () => void;
  /** Tells a view that just started who else is here. */
  begin: () => void;
  /** Takes what the view shows the others. What is too large goes nowhere. */
  set: (data: JsonObject) => void;
}

const nothing = (): undefined => {};

/** That of a Store without the feature. */
const NO_ATTENDANCE: Attendance = { asking: nothing, take: () => Infinity, lost: nothing, begin: nothing, set: nothing, seen: nothing, stop: nothing };

/** What the host knows: nobody until the Store said. */
interface Known {
  mark?: string;
  others: Present[];
}

const NOBODY: Known = { others: [] };

const markIn = ({ mark }: Known): { mark?: string } => (mark === undefined ? {} : { mark });

/** `tell` tells the view who else is here, when it is ready to hear it. */
export const createAttendance = ([serving, ports]: [Serving, HostPorts], tell: (params: PresenceOthersParams) => void): Attendance => {
  const { url, link, viewId, capability: { presence: limits, limits: { syncIntervalMs: maxBackoffMs } } } = serving;
  if (limits === undefined) return NO_ATTENDANCE;
  const state = { known: NOBODY };
  const { offer, repeat, pace, seen, stop } = createSender({ ...ports, maxBackoffMs, send: (data) => link.host({ operation: SET, input: { url, viewId, data }, requestId: ports.id() }) });
  const know = (known: Known): void => {
    const changes = [state.known, known].some(({ others }) => others.length > 0);
    state.known = known;
    if (changes) tell({ others: known.others });
  };
  return {
    seen,
    stop,
    asking: () => ({ here: { viewId, ...markIn(state.known) } }),
    take: (here) => {
      if (here === undefined) return Infinity;
      const { mark, others, isSet, nextMs } = here;
      const isNew = mark !== state.known.mark;
      if (isNew) know({ mark, others });
      pace(others.length > 0 ? nextMs : Math.max(nextMs, ALONE_MS));
      if (!isSet) repeat();
      return isNew ? nextMs : Infinity;
    },
    lost: () => {
      know(NOBODY);
      pace(Infinity);
    },
    begin: () => {
      know(state.known);
    },
    set: (data) => {
      if (presenceProblem({ data, limits }) === undefined) offer(data);
    },
  };
};
