import { METHOD_NOT_FOUND, METHOD_SCHEMAS, type Methods, type Peer, validate } from "@agentpages/protocol";
import type { Mounted } from "../types.js";

type Asked = "agentpages/view/inspect" | "agentpages/view/print" | "agentpages/view/export";

interface Asking extends Pick<Mounted, "inspect" | "print" | "export"> {
  /** Tells that the view is initialized, so it can be asked. */
  begin: () => void;
}

const nothing = (): void => {};

/** Asks a view about its page, once it is initialized. */
export const askingView = (peer: Peer, timeoutMs: number): Asking => {
  let begin = nothing;
  const initialized = new Promise<void>((resolve) => {
    begin = resolve;
  });
  const ask = async <M extends Asked>(method: M, params: Methods[M]["params"]): Promise<Methods[M]["result"] | undefined> => {
    await initialized;
    const reply = await peer.request({ method, params, timeoutMs });
    if (method !== "agentpages/view/inspect" && reply.kind === "error" && reply.error.code !== METHOD_NOT_FOUND) throw new Error(reply.error.message);
    const read = validate(METHOD_SCHEMAS[method].result, reply.kind === "result" ? reply.result : undefined);
    return read.ok ? read.value : undefined;
  };
  return {
    begin,
    inspect: (parts) => ask("agentpages/view/inspect", { parts }),
    print: (asked) => ask("agentpages/view/print", asked),
    export: (asked) => ask("agentpages/view/export", asked),
  };
};
