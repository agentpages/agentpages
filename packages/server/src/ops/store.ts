import {
  type Answer,
  base64Length,
  type Capability,
  CapabilitySchema,
  hasFeature,
  type HostRequest,
  isToolName,
  METHOD_NOT_FOUND,
  PROTOCOL_VERSION,
  type ToolName,
  TOOLS,
  validate,
  type ViewRequest,
} from "@agentpages/protocol";
import { actorsUnder } from "../access/actor.js";
import type { Agent, Visitor } from "../access/principal.js";
import { createHolds, type HoldLimits } from "../holds/holds.js";
import { createWaking } from "../holds/waking.js";
import type { Ports } from "../ports/ports.js";
import { type Handler, type Shown, sweep } from "../pipeline/index.js";
import { checksWith } from "../types/checks.js";
import { HOST_HANDLERS, liveHandlersOf, methodsOf } from "./operations.js";
import { toolsOf } from "./tools.js";

export interface StoreConfig {
  /** How many `pages_heads` the Store holds at a time, in this process. It answers any other at once. */
  holds: HoldLimits;
  /** The limits and the features the Store advertises. `render` is not one of them: the Store advertises it exactly when it has a renderer. */
  capability: Omit<Capability, "version" | "render">;
  /** What every page `url` starts with: a URL, such as `https://pages.example/p/`. */
  baseUrl: string;
  /**
   * The secret the id of a viewer is made with: at least 32 bytes that nobody can guess. A Store with another key
   * gives every viewer another id.
   */
  actorKey: string;
}

export interface ToolCall {
  tool: string;
  input: unknown;
  principal: Agent;
}

/** An agent's edit or read of a live document: the `LiveEditParams` or the `LiveReadParams` of the protocol. */
export interface LiveCall {
  input: unknown;
  principal: Agent;
}

export interface HostCall extends HostRequest {
  principal: Visitor;
  /** Aborted when nobody waits for the answer any more. */
  signal?: AbortSignal;
}

export interface ViewCall extends ViewRequest {
  principal: Visitor;
}

export interface Store {
  /** What the Store advertises under the extension identifier. */
  readonly capability: Capability;
  /** The tools the Store lists: those whose features it advertises. */
  readonly tools: readonly ToolName[];
  /** Answers a tool call of an agent. */
  call(request: ToolCall): Promise<Answer>;
  /** Answers an operation a host runs for a viewer. */
  host(request: HostCall): Promise<Answer>;
  /** Answers a method a view calls on its host. A method of a feature the Store does not advertise is unknown. */
  view(request: ViewCall): Promise<Answer>;
  /**
   * Edits a live document for the agent who owns its page: its model makes the edit of the document as it is, and the
   * change and the `opId` are saved together. The tools that edit documents are built on it.
   */
  edit(request: LiveCall): Promise<Answer>;
  /** Reads a live document for the agent who owns its page, as it is or as a revision left it. */
  read(request: LiveCall): Promise<Answer>;
  /**
   * Clears up to `limit` remembered requests and up to `limit` commits that are past their retention, and resolves
   * with how many it cleared: 0 means nothing is past retention now. Any number of processes may call it at any time.
   * It throws when `limit` is not a positive safe integer. A rejection means the storage failed: call it again.
   */
  sweep(limit: number): Promise<number>;
  /** Answers every request it holds, and holds no other: for when its process ends. */
  release(): void;
}

/** Handlers by the name a request asks for them under. A name of `Object.prototype` is not one of them. */
const byName = <H>(handlers: Record<string, H>): Map<string, H> => new Map(Object.entries(handlers));

const unknownMethod = (): Promise<Answer> => Promise.resolve({ kind: "unknown-method", code: METHOD_NOT_FOUND });

const modelsIn = ({ state }: Capability): string[] => state?.models ?? [];

const hasModels = (capability: Capability, { models = [] }: { models?: readonly string[] }): boolean => models.every((model) => modelsIn(capability).includes(model));

const lists =
  (capability: Capability) =>
  (tool: string): tool is ToolName =>
    isToolName(tool) && TOOLS[tool].requires.every((feature) => hasFeature(capability, feature)) && hasModels(capability, TOOLS[tool]);

const listed = (capability: Capability): ToolName[] => Object.keys(TOOLS).filter(lists(capability));

/** The bytes of the largest single field a request can carry: an html, or a file or an update as base64. */
const largestField = ({ limits, files, state }: Capability): number =>
  Math.max(limits.maxHtmlBytes, base64Length(files?.maxFileBytes ?? 0), base64Length(state?.maxUpdateBytes ?? 0));

/** What the Store advertises, once it is known to be a capability of section 3 of the spec that a Store can keep. */
const advertised = ({ renderer }: Ports, config: StoreConfig): Capability => {
  const render = renderer && { render: renderer.limits };
  const checked = validate(CapabilitySchema, { version: PROTOCOL_VERSION, ...config.capability, ...render });
  if (!checked.ok) throw new TypeError(`The capability is not valid: ${JSON.stringify(checked.issues)}`);
  const { opRetentionSeconds, commitRetentionSeconds } = checked.value.limits;
  if (commitRetentionSeconds < opRetentionSeconds) {
    throw new RangeError("commitRetentionSeconds must be at least opRetentionSeconds.");
  }
  if (checked.value.limits.maxWaitMs >= checked.value.limits.requestTimeoutMs) {
    throw new RangeError("maxWaitMs must be less than requestTimeoutMs.");
  }
  if (checked.value.limits.maxRequestBytes < largestField(checked.value)) {
    throw new RangeError("maxRequestBytes must be at least maxHtmlBytes and the base64 length of maxFileBytes and maxUpdateBytes.");
  }
  return checked.value;
};

/** Section 6 of the spec: a Store has every model it advertises. */
const checkModels = (capability: Capability, { models }: Ports): void => {
  const missing = modelsIn(capability).find((name) => !models.has(name));
  if (missing !== undefined) throw new RangeError(`The Store has no model ${missing}.`);
};

const positive = (limit: number): number => {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError("limit must be a positive safe integer.");
  return limit;
};

/**
 * A Store over the given ports. All it knows is in `ports.storage`: in memory it keeps only schemas it compiled. It
 * throws when `config` is not valid, or names a model that is not among `ports.models`, or those of decks without
 * `ports.decks`.
 */
export const createStore = (ports: Ports, config: StoreConfig): Store => {
  const capability = advertised(ports, config);
  checkModels(capability, ports);
  if (!URL.canParse(config.baseUrl)) throw new TypeError("baseUrl must be a URL.");
  const actors = actorsUnder(config.actorKey);
  const waking = createWaking(ports);
  const deps = { ...ports, capability, baseUrl: config.baseUrl, actors, checks: checksWith(ports.compiler), waking, holds: createHolds({ waking, timers: ports.timers }, config.holds) };
  const tools = byName<Handler<unknown, unknown, Agent>>(toolsOf(capability, ports));
  const operations = byName<Handler<unknown, unknown, Visitor>>(HOST_HANDLERS);
  const live = byName<Handler<unknown, unknown, Agent>>(liveHandlersOf(capability));
  const answerLive = (name: string, { input, principal }: LiveCall): Promise<Answer> =>
    live.get(name)?.answer({ deps, method: `live_${name}`, input, principal, requestId: ports.ids.id() }) ?? unknownMethod();
  const methods = byName<Shown<unknown, unknown>>(methodsOf(capability));
  return {
    capability,
    tools: listed(capability),
    call: ({ tool, input, principal }) =>
      tools.get(tool)?.answer({ deps, method: tool, input, principal, requestId: ports.ids.id() }) ?? unknownMethod(),
    host: ({ operation, input, principal, requestId, signal }) =>
      operations.get(operation)?.answer({ deps, method: operation, input, principal, requestId, signal }) ?? unknownMethod(),
    view: ({ method, params, url, principal, requestId }) =>
      methods.get(method)?.(url).answer({ deps, method, input: params, principal, requestId }) ?? unknownMethod(),
    edit: (request) => answerLive("edit", request),
    read: (request) => answerLive("read", request),
    sweep: (limit) => sweep(deps, positive(limit)),
    release: () => {
      deps.holds.release();
    },
  };
};
