import {
  type Answer,
  EXTENSION_ID,
  failure,
  type HostCapability,
  type Implementation,
  type InitializeResult,
  MCP_APPS_VERSION,
  methodNotFound,
  type PeerHandlers,
  PING,
  PROTOCOL_VERSION,
  type Served,
  toJsonRpcError,
  UI_INITIALIZE,
  UI_OPEN_LINK,
} from "@agentpages/protocol";
import type { HostPorts, Serving } from "../types.js";
import { addressIn } from "./address.js";

const HOST_INFO: Implementation = { name: "@agentpages/host", version: PROTOCOL_VERSION };

const advertised = ({ access, capability: { version, limits, state, identity, files, presence } }: Serving): HostCapability => ({
  version,
  limits,
  access,
  ...(state && { state }),
  ...(identity && { identity }),
  ...(files && { files }),
  ...(presence && { presence }),
});

const initialized = (serving: Serving): InitializeResult => ({
  protocolVersion: MCP_APPS_VERSION,
  hostInfo: HOST_INFO,
  hostCapabilities: { openLinks: {}, experimental: { [EXTENSION_ID]: advertised(serving) } },
  hostContext: {},
});

const servedOf = (answer: Answer): Served => {
  if (answer.kind === "result") return { result: answer.result };
  return { error: answer.kind === "failure" ? toJsonRpcError(answer.failure) : methodNotFound() };
};

const NOT_A_LINK = "url must be an absolute https, http or mailto URL without a username or a password.";

const linked = (params: unknown, [{ on }, { id }]: [Serving, HostPorts]): Served => {
  const url = addressIn(params);
  if (url === undefined) return { error: toJsonRpcError(failure({ error: "InvalidParams", requestId: id(), message: NOT_A_LINK })) };
  on({ kind: "link", url });
  return { result: {} };
};

/**
 * Answers what a view asks: `ui/initialize`, `ping` and `ui/open-link` here, everything else by the Store, asked once
 * under a `requestId` the host chose (REL-11, REL-25).
 */
export const answering =
  (serving: Serving, ports: HostPorts): PeerHandlers["request"] =>
  async ({ method, params }) => {
    const { link, url } = serving;
    if (method === UI_INITIALIZE) return { result: initialized(serving) };
    if (method === PING) return { result: {} };
    if (method === UI_OPEN_LINK) return linked(params, [serving, ports]);
    return servedOf(await link.view({ method, params, url, requestId: ports.id() }));
  };
