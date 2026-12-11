import {
  type Answer,
  type Capability,
  EXTENSION_ID,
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
  invalidParams,
  METHOD_SCHEMAS,
  validate,
} from "@agentpages/protocol";
import { FRAME } from "./frames.js";
import type { HostPorts, Serving } from "../types.js";

const HOST_INFO: Implementation = { name: "@agentpages/host", version: PROTOCOL_VERSION };

const advertised = ({ version, limits, state, identity, files }: Capability, hasFrames: boolean): HostCapability => ({
  version,
  limits,
  ...(state && { state }),
  ...(identity && { identity }),
  ...(files && { files }),
  ...(hasFrames && { frames: {} }),
});

const initialized = (capability: Capability, hasFrames: boolean): InitializeResult => ({
  protocolVersion: MCP_APPS_VERSION,
  hostInfo: HOST_INFO,
  hostCapabilities: { experimental: { [EXTENSION_ID]: advertised(capability, hasFrames) } },
  hostContext: {},
});

/** What answers `agentpages/frames/open`, where the host has frames. */
export type FrameRequest = (params: { url: string }) => Promise<Served>;

const framed = (frame: FrameRequest, params: unknown): Promise<Served> => {
  const checked = validate(METHOD_SCHEMAS[FRAME].params, params);
  return checked.ok ? frame(checked.value) : Promise.resolve({ error: toJsonRpcError(invalidParams({ requestId: "frame", issues: checked.issues })) });
};

const servedOf = (answer: Answer): Served => {
  if (answer.kind === "result") return { result: answer.result };
  return { error: answer.kind === "failure" ? toJsonRpcError(answer.failure) : methodNotFound() };
};

/**
 * Answers what a view asks: `ui/initialize` and `ping` here, everything else by the Store, asked once under a
 * `requestId` the host chose (REL-11, REL-25).
 */
export const answering =
  ({ capability, link, url }: Serving, { id, frame }: HostPorts & { frame?: FrameRequest }): PeerHandlers["request"] =>
  async ({ method, params }) => {
    if (method === UI_INITIALIZE) return { result: initialized(capability, frame !== undefined) };
    if (method === PING) return { result: {} };
    if (method === FRAME && frame !== undefined) return framed(frame, params);
    return servedOf(await link.view({ method, params, url, requestId: id() }));
  };
