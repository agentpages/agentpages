import { type Capability, EXTENSION_ID } from "@agentpages/protocol";
import type { Agent, Store } from "@agentpages/server";
import { McpServer, ProtocolError, ProtocolErrorCode } from "@modelcontextprotocol/server";
import { instructionsOf } from "./instructions.js";
import { readResource, RESOURCE_TEMPLATES } from "./resources/read.js";
import { answerCall } from "./tools/call.js";
import { listTools } from "./tools/list.js";

const SERVER_NAME = "agentpages";

/** `T` as the JSON object it is on the wire. */
type Json<T> = T extends object ? { [K in keyof T]: Json<T[K]> } : T;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * A handler of `tools/call` gets only what the SDK could read, and the SDK answers the rest itself, with the text of
 * its validator. The handler of requests that no other handler takes gets every call as it arrived.
 */
const answerRest =
  (store: Store, principal: Agent): NonNullable<McpServer["server"]["fallbackRequestHandler"]> =>
  ({ method, params }) => {
    if (method !== "tools/call") throw new ProtocolError(ProtocolErrorCode.MethodNotFound, "Method not found");
    return answerCall({ store, principal, params: isObject(params) ? params : {} });
  };

/**
 * The MCP server of a Store, for one agent: its tools, the resources of its `kind: "html"` versions, and its
 * capability under the extension identifier. It has no transport: connect what it returns to one, once for each
 * connection or request.
 */
export const createAgentServer =
  (store: Store) =>
  (principal: Agent): McpServer => {
    const advertised: Json<Capability> = store.capability;
    const mcp = new McpServer(
      { name: SERVER_NAME, version: store.capability.version },
      { capabilities: { tools: { listChanged: false }, resources: { listChanged: false }, extensions: { [EXTENSION_ID]: advertised } }, instructions: instructionsOf(store.tools) },
    );
    const { server } = mcp;
    server.setRequestHandler("tools/list", () => listTools(store));
    server.removeRequestHandler("tools/call");
    server.fallbackRequestHandler = answerRest(store, principal);
    server.setRequestHandler("resources/list", () => ({ resources: [] }));
    server.setRequestHandler("resources/templates/list", () => RESOURCE_TEMPLATES);
    server.setRequestHandler("resources/read", ({ params }) => readResource(store, { uri: params.uri, principal }));
    return mcp;
  };
