import type { Cancel, HeadsParams, HeadsResult } from "@agentpages/protocol";
import type { Visitor } from "../access/principal.js";
import type { CheckedRequest } from "../pipeline/operation.js";
import { hereAt } from "./here.js";
import { LINGER_MS } from "./linger.js";

/** The longest a request of a view that others may see is held, so that they soon learn when its browser vanished (PRESENCE-6). */
const COMPANY_MS = 8000;

/** After a request held for more than this, a view lingers less: it would otherwise be there for too long after its browser vanished. */
const LONG_MS = 5000;
const LINGER_AFTER_LONG_MS = 2000;

/** The other views of the page, for one request for its heads. */
export interface Company {
  /** What the answer says of them. */
  told: () => Pick<HeadsResult, "here">;
  /** Whether they are others than the host knows, and it is time to say so. */
  isNew: () => boolean;
  /** Whether the request was held for as long as one may be whose view others see. */
  isOverdue: () => boolean;
  /** Calls `stir` whenever one of these may have become so. */
  watch: (stir: () => void) => Cancel;
  leave: Cancel;
}

/** The company of a request that reads the page `pageId`, when the host asks for it and gets an answer. The view it is for stays until it leaves. */
export const companyOf = async ({ deps, params: { here }, principal, signal }: CheckedRequest<HeadsParams, Visitor>, pageId: string): Promise<Company | undefined> => {
  const { actors, capability, presences, timers } = deps;
  if (capability.presence === undefined || here === undefined || principal.kind === "render") return undefined;
  const seat = { pageId, key: await actors.keyOf({ pageId, viewId: here.viewId }) };
  const passed = new Set<"due" | "long" | "overlong">();
  const isNew = (): boolean => passed.has("due") && presences.read(seat).mark !== here.mark;
  const isSeen = (): boolean => {
    const { isSet, isAlone } = presences.read(seat);
    return isSet && !isAlone;
  };
  const isOverdue = (): boolean => passed.has("overlong") && isSeen();
  const leave = presences.stay(seat);
  return {
    told: () => ({ here: hereAt(presences, seat) }),
    isNew,
    isOverdue,
    watch: (stir) => {
      const look = (): void => {
        if (isNew() || isOverdue()) stir();
      };
      const pass = (mark: "due" | "long" | "overlong") => (): void => {
        passed.add(mark);
        look();
      };
      const ending = [
        presences.watch(pageId, look),
        timers.after(hereAt(presences, seat).nextMs, pass("due")),
        timers.after(LONG_MS, pass("long")),
        timers.after(COMPANY_MS, pass("overlong")),
      ];
      return () => {
        ending.forEach((end) => { end(); });
      };
    },
    leave: () => {
      leave(passed.has("long") && signal?.aborted !== true ? LINGER_AFTER_LONG_MS : LINGER_MS);
    },
  };
};
