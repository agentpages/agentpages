import { type Inspection, METHOD_SCHEMAS, type MethodName, type Peer, validate } from "@agentpages/protocol";
import type { Mounted } from "../types.js";

interface Inspecting extends Pick<Mounted, "inspect"> {
  /** Tells that the view is initialized, so it can be asked. */
  begin: () => void;
}

const INSPECT: Extract<MethodName, "agentpages/view/inspect"> = "agentpages/view/inspect";

/** Asks a view to inspect parts of its page, once it is initialized. */
export const inspecting = (peer: Peer, timeoutMs: number): Inspecting => {
  const state = { begin: (): void => {} };
  const initialized = new Promise<void>((resolve) => {
    state.begin = resolve;
  });
  return {
    begin: state.begin,
    inspect: async (parts): Promise<Inspection | undefined> => {
      await initialized;
      const reply = await peer.request({ method: INSPECT, params: { parts }, timeoutMs });
      const read = validate(METHOD_SCHEMAS[INSPECT].result, reply.kind === "result" ? reply.result : undefined);
      return read.ok ? read.value : undefined;
    },
  };
};
