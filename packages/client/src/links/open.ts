import { type OpenLinkParams, type Peer, UI_OPEN_LINK } from "@agentpages/protocol";

/** Asks the host once to open an address: a click that is asked for again could open it twice. */
export const linkOpener =
  (peer: Peer, timeoutMs: number) =>
  async (url: string): Promise<boolean> => {
    const params: OpenLinkParams = { url };
    const { kind } = await peer.request({ method: UI_OPEN_LINK, params, timeoutMs });
    return kind === "result";
  };
