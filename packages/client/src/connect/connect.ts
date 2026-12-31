import {
  type Committed,
  createPeer,
  EXTENSION_ID,
  failure,
  type HostCapability,
  type InitializeParams,
  InitializeResultSchema,
  MCP_APPS_VERSION,
  METHOD_SCHEMAS,
  type MethodName,
  methodNotFound,
  type Methods,
  NOTIFICATION_SCHEMAS,
  type Peer,
  type PeerHandlers,
  PING,
  PROTOCOL_VERSION,
  type Schema,
  type Served,
  toJsonRpcError,
  UI_INITIALIZE,
  UI_INITIALIZED,
  UI_TEARDOWN,
  validate,
} from "@agentpages/protocol";
import { pageCaller } from "../page/call.js";
import { createRequests } from "../requests/ask.js";
import { createState } from "../state/state.js";
import { type FeatureEvents, featuresOf } from "./features.js";
import type { Client, ClientPorts, ViewHandlers } from "./types.js";

/** How long a view waits for the answer to `ui/initialize`, before it knows the host's `requestTimeoutMs`. */
const INITIALIZE_TIMEOUT_MS = 30_000;

const INITIALIZE: InitializeParams = {
  appInfo: { name: "@agentpages/client", version: PROTOCOL_VERSION },
  appCapabilities: {},
  protocolVersion: MCP_APPS_VERSION,
};

/** What the host's messages reach. Before the view is connected, a notification reaches nothing and a teardown ends nothing. */
interface Session extends FeatureEvents {
  handlers: ViewHandlers;
  committed: (committed: Committed) => void;
  /** Ends what the client is doing, when the host tears the view down. The peer closes itself after the answer. */
  end: () => void;
}

type Asked = Parameters<PeerHandlers["request"]>[0];

interface Handling<M extends MethodName> {
  method: M;
  /** What the params must be, in words. */
  expected: string;
  handler: ((params: Methods[M]["params"]) => Promise<Methods[M]["result"]>) | undefined;
}

/** Answers a request with what the page says, when the page can and the params are right. */
const answering = async <M extends MethodName>({ id, params }: Asked, { method, expected, handler }: Handling<M>): Promise<Served> => {
  if (handler === undefined) return { error: methodNotFound() };
  const asked = validate(METHOD_SCHEMAS[method].params, params);
  if (!asked.ok) return { error: toJsonRpcError(failure({ error: "InvalidParams", requestId: String(id), message: expected })) };
  try {
    return { result: await handler(asked.value) };
  } catch (thrown) {
    return { error: toJsonRpcError(failure({ error: "Internal", requestId: String(id), message: String(thrown) })) };
  }
};

/** The answer to a request of the host. That to a teardown is the last thing the view sends (EXT-8, RPC-4). */
const serve = (session: Session, asked: Asked): Promise<Served> | Served => {
  const { method } = asked;
  const { inspect, print, export: exported } = session.handlers;
  if (method === PING) return { result: {} };
  if (method === "agentpages/view/inspect") return answering(asked, { method, expected: "parts must be a list of at most 100 ids.", handler: inspect });
  if (method === "agentpages/view/print") return answering(asked, { method, expected: "as must be pdf or png, part an id, and notes, for a pdf only, true.", handler: print });
  if (method === "agentpages/view/export") return answering(asked, { method, expected: "format and part must be ids.", handler: exported });
  if (method !== UI_TEARDOWN) return { error: methodNotFound() };
  session.end();
  return { result: {}, last: true };
};

const deliver = <T>(schema: Schema<T>, [params, take]: [unknown, (value: T) => void]): void => {
  const checked = validate(schema, params);
  if (checked.ok) take(checked.value);
};

const handlersOf = (session: Session): PeerHandlers => ({
  request: (asked) => Promise.resolve(serve(session, asked)),
  notification: ({ method, params }) => {
    if (method === "agentpages/state/committed") deliver(NOTIFICATION_SCHEMAS[method].params, [params, session.committed]);
    if (method === "agentpages/view/threads") deliver(NOTIFICATION_SCHEMAS[method].params, [params, session.threads]);
    if (method === "agentpages/frames/receive") deliver(NOTIFICATION_SCHEMAS[method].params, [params, session.received]);
    if (method === "agentpages/presence/others") deliver(NOTIFICATION_SCHEMAS[method].params, [params, ({ others }) => { session.others(others); }]);
  },
});

interface Host {
  capability: HostCapability;
  opensLinks: boolean;
}

const initialize = async (peer: Peer): Promise<Host> => {
  const call = { method: UI_INITIALIZE, params: INITIALIZE, timeoutMs: INITIALIZE_TIMEOUT_MS };
  const reply: { kind: string; result?: unknown } = await peer.request(call);
  if (reply.kind === "closed") throw new Error("The host tore the view down before it was connected.");
  const result = validate(InitializeResultSchema, reply.result);
  if (!result.ok) {
    peer.close();
    throw new Error("The host does not advertise agentpages.");
  }
  const { experimental, openLinks } = result.value.hostCapabilities;
  return { capability: experimental[EXTENSION_ID], opensLinks: openLinks !== undefined };
};

/**
 * Runs the `ui/initialize` handshake with the host. Rejects when the host does not answer it as one that advertises
 * agentpages, or tears the view down first. A feature is on the client exactly when the host advertises it (EXT-3).
 * The host may ask for what `handlers` answer as soon as it is initialized.
 */
export const connect = async (ports: ClientPorts, handlers: ViewHandlers = {}): Promise<Client> => {
  const session: Session = { handlers, committed: () => {}, threads: () => {}, received: () => {}, others: () => {}, end: () => {} };
  const sent = { requests: 0 };
  const id = (): number => {
    sent.requests += 1;
    return sent.requests;
  };
  const peer = createPeer({ port: ports.port, timers: ports.timers, id }, handlersOf(session));
  const { capability, opensLinks } = await initialize(peer);
  const asking = { ...ports, peer, limits: capability.limits };
  const requests = createRequests(asking);
  const call = pageCaller(ports.report);
  const live = createState({ asking, requests, call, hearsCommits: capability.state?.liveChanges === true, opId: ports.opId });
  const features = featuresOf({ capability, opensLinks, peer, requests, call, opId: ports.opId });
  Object.assign(session, { committed: live.committed, ...features.events });
  session.end = () => {
    requests.close();
    live.close();
  };
  peer.notify({ method: UI_INITIALIZED });
  return {
    capability,
    threads: features.threads,
    ...(capability.state === undefined ? {} : { state: { ...live.state, limits: capability.state } }),
    ...features.client,
  };
};
