import type { Cancel, HeadsParams, HeadsResult } from "@agentpages/protocol";
import type { Visitor } from "../access/principal.js";
import type { CheckedRequest } from "../pipeline/operation.js";
import { hereAt } from "./here.js";

/** The other views of the page, for one request for its heads. */
export interface Company {
  /** What the answer says of them. */
  told: () => Pick<HeadsResult, "here">;
  /** Whether they are others than the host knows, and it is time to say so. */
  isNew: () => boolean;
  /** Calls `stir` whenever that may have become so. */
  watch: (stir: () => void) => Cancel;
  leave: Cancel;
}

/** That of a host that does not ask, or that gets no answer. */
const NONE: Company = { told: () => ({}), isNew: () => false, watch: () => () => {}, leave: () => {} };

/** The company of a request that reads the page `pageId`. The view it is for stays until it leaves. */
export const companyOf = async ({ deps, params: { here }, principal }: CheckedRequest<HeadsParams, Visitor>, pageId: string): Promise<Company> => {
  const { actors, capability, presences, timers } = deps;
  if (capability.presence === undefined || here === undefined || principal.kind === "render") return NONE;
  const seat = { pageId, key: await actors.keyOf({ pageId, viewId: here.viewId }) };
  const state = { isDue: false };
  const isNew = (): boolean => state.isDue && presences.read(seat).mark !== here.mark;
  return {
    told: () => ({ here: hereAt(presences, seat) }),
    isNew,
    watch: (stir) => {
      const look = (): void => {
        if (isNew()) stir();
      };
      const unwatch = presences.watch(seat, look);
      const cancel = timers.after(hereAt(presences, seat).nextMs, () => {
        state.isDue = true;
        look();
      });
      return () => {
        unwatch();
        cancel();
      };
    },
    leave: presences.stay(seat),
  };
};
