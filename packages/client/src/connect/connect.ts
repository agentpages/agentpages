import {
  type Committed,
  createPeer,
  EXTENSION_ID,
  type HostCapability,
  type InitializeParams,
  InitializeResultSchema,
  MCP_APPS_VERSION,
  methodNotFound,
  NOTIFICATION_SCHEMAS,
  type Peer,
  type PeerHandlers,
  PING,
  PROTOCOL_VERSION,
  type Served,
  UI_INITIALIZE,
  UI_INITIALIZED,
  UI_TEARDOWN,
  validate,
} from "@agentpages/protocol";
import { createFiles } from "../files/files.js";
import { createIdentity } from "../identity/identity.js";
import { createRequests } from "../requests/ask.js";
import { createState } from "../state/state.js";
import type { Client, ClientPorts } from "./types.js";

/** How long a view waits for the answer to `ui/initialize`, before it knows the host's `requestTimeoutMs`. */
const INITIALIZE_TIMEOUT_MS = 30_000;

const INITIALIZE: InitializeParams = {
  appInfo: { name: "@agentpages/client", version: PROTOCOL_VERSION },
  appCapabilities: {},
  protocolVersion: MCP_APPS_VERSION,
};

/** What the host's messages reach once the view is connected. */
interface Connected {
  committed: (committed: Committed) => void;
  teardown: () => void;
}

const serve = (connected: Connected, method: string): Served => {
  if (method === UI_TEARDOWN) connected.teardown();
  return method === PING || method === UI_TEARDOWN ? { result: {} } : { error: methodNotFound() };
};

const handlersOf = (connected: Connected): PeerHandlers => ({
  request: ({ method }) => Promise.resolve(serve(connected, method)),
  notification: ({ method, params }) => {
    const committed = validate(NOTIFICATION_SCHEMAS["agentpages/state/committed"].params, params);
    if (method === "agentpages/state/committed" && committed.ok) connected.committed(committed.value);
  },
});

const initialize = async (peer: Peer): Promise<HostCapability> => {
  const call = { method: UI_INITIALIZE, params: INITIALIZE, timeoutMs: INITIALIZE_TIMEOUT_MS };
  const reply: { kind: string; result?: unknown } = await peer.request(call);
  const result = validate(InitializeResultSchema, reply.result);
  if (result.ok) return result.value.hostCapabilities.experimental[EXTENSION_ID];
  peer.close();
  throw new Error("The host does not advertise agentpages.");
};

/**
 * Runs the `ui/initialize` handshake with the host. Rejects when the host does not answer it as one that advertises
 * agentpages. A feature is on the client exactly when the host advertises it (EXT-3).
 */
export const connect = async (ports: ClientPorts): Promise<Client> => {
  const connected: Connected = { committed: () => {}, teardown: () => {} };
  const sent = { requests: 0 };
  const id = (): number => {
    sent.requests += 1;
    return sent.requests;
  };
  const peer = createPeer({ port: ports.port, timers: ports.timers, id }, handlersOf(connected));
  const capability = await initialize(peer);
  const requests = createRequests({ ...ports, peer, limits: capability.limits });
  const live = createState({ ...ports, requests, limits: capability.limits });
  connected.committed = live.committed;
  connected.teardown = () => {
    requests.close();
    live.close();
  };
  peer.notify({ method: UI_INITIALIZED });
  return {
    capability,
    ...(capability.state === undefined ? {} : { state: live.state }),
    ...(capability.identity === undefined ? {} : { identity: createIdentity(requests) }),
    ...(capability.files === undefined ? {} : { files: createFiles({ requests, opId: ports.opId }) }),
  };
};
