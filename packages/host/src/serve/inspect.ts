import { type Inspection, METHOD_SCHEMAS, type MethodName, type Peer, validate } from "@agentpages/protocol";
import type { Mounted } from "../types.js";

interface Inspecting extends Pick<Mounted, "inspect"> {
  /** Tells that the view is initialized, so it can be asked. */
  begin: () => void;
}

const INSPECT: Extract<MethodName, "agentpages/view/inspect"> = "agentpages/view/inspect";

const nothing = (): void => {};

/** Asks a view to inspect parts of its page, once it is initialized. */
export const inspecting = (peer: Peer, timeoutMs: number): Inspecting => {
  let begin = nothing;
  const initialized = new Promise<void>((resolve) => {
    begin = resolve;
  });
  return {
    begin,
    inspect: async (parts): Promise<Inspection | undefined> => {
      await initialized;
      const { result } = { result: undefined, ...(await peer.request({ method: INSPECT, params: { parts }, timeoutMs })) };
      const read = validate(METHOD_SCHEMAS[INSPECT].result, result);
      return read.ok ? read.value : undefined;
    },
  };
};
