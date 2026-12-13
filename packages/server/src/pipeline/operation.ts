import type { Answer, Capability, Problem, Schema, Scope } from "@agentpages/protocol";
import type { Actors } from "../access/actor.js";
import type { Principal, Visitor } from "../access/principal.js";
import type { Holds } from "../holds/holds.js";
import type { Waking } from "../holds/waking.js";
import type { Ports } from "../ports/ports.js";
import type { Checks } from "../types/checks.js";
import type { Key, Tx } from "@agentpages/storage";
import type { Outcome } from "./outcome.js";

export interface Deps extends Ports {
  readonly capability: Capability;
  /** A page's `url` is this, its `pageId`, a slash and its secret. */
  readonly baseUrl: string;
  /** How the Store names who makes a request. */
  readonly actors: Actors;
  /** The compiled schemas the Store keeps in memory. */
  readonly checks: Checks;
  readonly waking: Waking;
  /** The requests the Store holds. */
  readonly holds: Holds;
}

/** A request as it arrives. */
export interface IncomingRequest<Who extends Principal> {
  deps: Deps;
  method: string;
  input: unknown;
  principal: Who;
  /** The id the request goes by: its host chose it for a host operation, and the Store for a tool call. */
  requestId: string;
  /** Aborted when nobody waits for the answer any more. */
  signal?: AbortSignal | undefined;
}

/** A well-formed request. */
export interface CheckedRequest<P, Who extends Principal = Principal> {
  deps: Deps;
  method: string;
  params: P;
  principal: Who;
  requestId: string;
  /** When the request arrived, as a timestamp. */
  at: string;
  signal: AbortSignal | undefined;
}

/** A request with the page or type it names, which the caller may use as the operation needs. */
export interface Context<P, T, Who extends Principal = Principal> extends CheckedRequest<P, Who> {
  target: T;
}

/** What a log record says a request was about. */
interface Names {
  opId?: string;
  pageId?: string;
  scope?: Scope;
}

/** Where a request points. */
export interface TargetLookup<P, T, Who extends Principal> {
  names: Names;
  /** One lock per page or type. */
  locks: Key[];
  /** The target, once it exists and the caller has access. */
  find(request: CheckedRequest<P, Who>, tx: Tx): Promise<Outcome<T>>;
}

/** The page or type a request names. Nothing when its params name none that could exist. */
export type FindTarget<P, T, Who extends Principal = Principal> = (params: P, deps: Deps) => TargetLookup<P, T, Who> | undefined;

export interface Spec<P, T, R, Who extends Principal> {
  target: FindTarget<P, T, Who>;
  /** What makes well-formed params malformed all the same. */
  malformed?: (params: P, deps: Deps) => Problem | undefined;
  /** The limit the request breaks. */
  limits?: (params: P, capability: Capability) => Problem | undefined;
  run: (context: Context<P, T, Who>, tx: Tx) => Promise<Outcome<R>>;
  /** What the log record says the request created. */
  created?: (result: R) => { seq?: number };
}

export interface Schemas<P, R> {
  readonly params: Schema<P>;
  readonly result: Schema<R>;
}

/** One operation of the Store, ready to answer requests. */
export interface Handler<P, R, Who extends Principal> {
  readonly schemas: Schemas<P, R>;
  readonly answer: (call: IncomingRequest<Who>) => Promise<Answer>;
}

/** A method of a view, ready to answer for the page behind the link its host holds. */
export type Shown<P, R> = (url: string) => Handler<P, R, Visitor>;
