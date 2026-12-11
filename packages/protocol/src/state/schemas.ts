import * as v from "valibot";
import { exchange, sealed } from "../common/seal.js";
import type { ExchangeSchemas, Schema } from "../common/validate.js";
import {
  Base64Schema,
  CountSchema,
  IdSchema,
  JsonObjectSchema,
  LimitSchema,
  ofPage,
  pagingEntries,
  type Raw,
  TimestampSchema,
  UuidSchema,
} from "../common/schemas.js";
import type { ToolsOf } from "../extension/names.js";
import type { StateMethods } from "./methods.js";
import type { Actor, Commit, Committed, Document, Op, Revision, Scope } from "./types.js";

type StateTools = ToolsOf<StateMethods>;

export const ScopeSchema: Raw<Scope> = v.picklist(["page", "viewer"]);

export const ActorSchema: Raw<Actor> = v.variant("kind", [
  v.object({ kind: v.literal("viewer"), id: IdSchema }),
  v.object({ kind: v.literal("anonymous") }),
  v.object({ kind: v.literal("agent") }),
]);

const RevisionSchema: Raw<Revision> = v.object({ revision: CountSchema, at: TimestampSchema, by: ActorSchema, deleted: v.boolean() });

const DocumentSchema: Raw<Document> = v.object({
  collection: IdSchema,
  id: IdSchema,
  data: JsonObjectSchema,
  revision: CountSchema,
  updatedAt: TimestampSchema,
  updatedBy: ActorSchema,
});

const named = { collection: IdSchema, id: IdSchema };

const ifRevision = v.exactOptional(CountSchema);

const OpSchema: Raw<Op> = v.variant("op", [
  v.object({ op: v.literal("put"), ...named, data: JsonObjectSchema, ifRevision }),
  v.object({ op: v.literal("delete"), ...named, ifRevision }),
  v.object({ op: v.literal("merge"), ...named, update: Base64Schema }),
  v.object({ op: v.literal("restore"), ...named, revision: CountSchema, ifRevision: CountSchema }),
]);

export const CommitSchema: Raw<Commit> = v.object({
  seq: CountSchema,
  opId: UuidSchema,
  at: TimestampSchema,
  by: ActorSchema,
  changes: v.array(
    v.object({
      ...named,
      revision: CountSchema,
      document: v.nullable(DocumentSchema),
      update: v.exactOptional(Base64Schema),
      notices: v.exactOptional(v.array(v.string())),
    }),
  ),
});

export const CommittedSchema: Schema<Committed> = sealed(v.object({ scope: ScopeSchema, commit: CommitSchema }));

const get = { scope: ScopeSchema, ...named, revision: v.exactOptional(CountSchema) };
const got = v.object({ document: v.nullable(DocumentSchema), state: v.exactOptional(Base64Schema) });
const list = { scope: ScopeSchema, collection: IdSchema, ...pagingEntries };
const listed = v.object({
  documents: v.array(DocumentSchema),
  seq: CountSchema,
  nextCursor: v.exactOptional(v.string()),
});
const commit = { scope: ScopeSchema, opId: UuidSchema, ops: v.array(OpSchema) };
const committed = v.object({ commit: CommitSchema });
const commits = { scope: ScopeSchema, since: CountSchema, limit: v.exactOptional(LimitSchema) };
const followed = v.object({ commits: v.array(CommitSchema), seq: CountSchema });
const history = { scope: ScopeSchema, ...named, ...pagingEntries };
const revisions = v.object({ revisions: v.array(RevisionSchema), nextCursor: v.exactOptional(v.string()) });

export const STATE_METHOD_SCHEMAS: ExchangeSchemas<StateMethods> = {
  "agentpages/state/get": exchange(v.object(get), got),
  "agentpages/state/list": exchange(v.object(list), listed),
  "agentpages/state/commit": exchange(v.object(commit), committed),
  "agentpages/state/commits": exchange(v.object(commits), followed),
  "agentpages/state/history": exchange(v.object(history), revisions),
};

export const STATE_TOOL_PARAMS: { readonly [T in keyof StateTools]: Raw<StateTools[T]["params"]> } = {
  state_get: ofPage(get),
  state_list: ofPage(list),
  state_commit: ofPage(commit),
  state_commits: ofPage(commits),
  state_history: ofPage(history),
};

export const STATE_TOOL_SCHEMAS: ExchangeSchemas<StateTools> = {
  state_get: exchange(STATE_TOOL_PARAMS.state_get, got),
  state_list: exchange(STATE_TOOL_PARAMS.state_list, listed),
  state_commit: exchange(STATE_TOOL_PARAMS.state_commit, committed),
  state_commits: exchange(STATE_TOOL_PARAMS.state_commits, followed),
  state_history: exchange(STATE_TOOL_PARAMS.state_history, revisions),
};
