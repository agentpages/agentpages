import { METHOD_SCHEMAS, type Methods, type Peer, validate } from "@agentpages/protocol";
import type { Mounted } from "../types.js";

type Asked = "agentpages/view/inspect" | "agentpages/view/print";

interface Asking extends Pick<Mounted, "inspect" | "print"> {
  /** Tells that the view is initialized, so it can be asked. */
  begin: () => void;
}

/** Asks a view about its page, once it is initialized. */
export const askingView = (peer: Peer, timeoutMs: number): Asking => {
  const state = { begin: (): void => {} };
  const initialized = new Promise<void>((resolve) => {
    state.begin = resolve;
  });
  const ask = async <M extends Asked>(method: M, params: Methods[M]["params"]): Promise<Methods[M]["result"] | undefined> => {
    await initialized;
    const reply = await peer.request({ method, params, timeoutMs });
    const read = validate(METHOD_SCHEMAS[method].result, reply.kind === "result" ? reply.result : undefined);
    return read.ok ? read.value : undefined;
  };
  return {
    begin: state.begin,
    inspect: (parts) => ask("agentpages/view/inspect", { parts }),
    print: (asked) => ask("agentpages/view/print", asked),
  };
};
