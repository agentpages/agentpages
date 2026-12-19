import {
  type Committed,
  type FrameMessage,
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
  type Present,
  PROTOCOL_VERSION,
  type Served,
  toJsonRpcError,
  UI_INITIALIZE,
  UI_INITIALIZED,
  UI_TEARDOWN,
  validate,
} from "@agentpages/protocol";
import { createFiles } from "../files/files.js";
import { createFrames } from "../frames/frames.js";
import { createIdentity } from "../identity/identity.js";
import { linkOpener } from "../links/open.js";
import { type CallPage, pageCaller } from "../page/call.js";
import { createPresence } from "../presence/presence.js";
import { createRequests } from "../requests/ask.js";
import { createState } from "../state/state.js";
import type { Client, ClientPorts, ViewHandlers } from "./types.js";

/** How long a view waits for the answer to `ui/initialize`, before it knows the host's `requestTimeoutMs`. */
const INITIALIZE_TIMEOUT_MS = 30_000;

const INITIALIZE: InitializeParams = {
  appInfo: { name: "@agentpages/client", version: PROTOCOL_VERSION },
  appCapabilities: {},
  protocolVersion: MCP_APPS_VERSION,
};

/** What the host's messages reach. Before the view is connected, a notification reaches nothing and a teardown ends nothing. */
interface Session {
  handlers: ViewHandlers;
  committed: (committed: Committed) => void;
  received: (message: FrameMessage) => void;
  others: (others: Present[]) => void;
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

const handlersOf = (session: Session): PeerHandlers => ({
  request: (asked) => Promise.resolve(serve(session, asked)),
  notification: ({ method, params }) => {
    const committed = validate(NOTIFICATION_SCHEMAS["agentpages/state/committed"].params, params);
    const received = validate(NOTIFICATION_SCHEMAS["agentpages/frames/receive"].params, params);
    if (method === "agentpages/state/committed" && committed.ok) session.committed(committed.value);
    if (method === "agentpages/frames/receive" && received.ok) session.received(received.value);
    const here = validate(NOTIFICATION_SCHEMAS["agentpages/presence/others"].params, params);
    if (method === "agentpages/presence/others" && here.ok) session.others(here.value.others);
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

/** The presence of the page, when the host has the feature, and what takes the list it sends. */
const attendedBy = ({ presence: limits }: HostCapability, through: { peer: Peer; call: CallPage }): Pick<Client, "presence"> & Pick<Session, "others"> =>
  limits === undefined ? { others: () => {} } : createPresence({ ...through, limits });

/**
 * Runs the `ui/initialize` handshake with the host. Rejects when the host does not answer it as one that advertises
 * agentpages, or tears the view down first. A feature is on the client exactly when the host advertises it (EXT-3).
 * The host may ask for what `handlers` answer as soon as it is initialized.
 */
export const connect = async (ports: ClientPorts, handlers: ViewHandlers = {}): Promise<Client> => {
  const session: Session = { handlers, committed: () => {}, received: () => {}, others: () => {}, end: () => {} };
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
  session.committed = live.committed;
  const frames = createFrames({ requests, peer });
  session.received = frames.received;
  const { others, ...attended } = attendedBy(capability, { peer, call });
  session.others = others;
  session.end = () => {
    requests.close();
    live.close();
  };
  peer.notify({ method: UI_INITIALIZED });
  return {
    capability,
    ...(capability.state === undefined ? {} : { state: { ...live.state, limits: capability.state } }),
    ...(capability.identity === undefined ? {} : { identity: createIdentity(requests) }),
    ...(capability.files === undefined ? {} : { files: createFiles({ requests, opId: ports.opId }) }),
    ...(capability.frames === undefined ? {} : { frames: { open: (url: string) => frames.open(url) } }),
    ...attended,
    ...(opensLinks ? { openLink: linkOpener(peer, capability.limits.requestTimeoutMs) } : {}),
  };
};
