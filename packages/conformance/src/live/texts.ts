import { type Change, METHOD_SCHEMAS, type Op, type PageContent, type StateHistoryResult, toBase64 } from "@agentpages/protocol";
import { collection, having, type Session, type, TYPE_PUBLISH, typed } from "../store/kit.js";
import { COMMIT, committing, doc, opOf, STATE_GET, type StateOp, type Surface, within } from "../store/surface.js";
import { LETTERS } from "./letters.js";

export const HISTORY: StateOp<StateHistoryResult> = opOf("state/history", METHOD_SCHEMAS["agentpages/state/history"]);

/** The live collection of every page of these cases. */
export const TEXTS = "texts";

/** Publishes the first version of type `n`, whose `texts` are live and whose `tasks` are not, and returns the content of a page of it. */
export const ofTexts = async (alice: Session, n: number): Promise<PageContent> => {
  await alice.ok(TYPE_PUBLISH, having(type(n, 0), ["collections", { [TEXTS]: { live: LETTERS }, tasks: collection({}) }]));
  return typed(n, 1);
};

/** Lines of letters as base64. */
export const lines = (...letters: string[]): string => toBase64(new TextEncoder().encode(letters.join("\n")));

/** A merge of letters into a text. */
export const merge = (id: string, ...letters: string[]): Op => ({ op: "merge", collection: TEXTS, id, update: lines(...letters) });

/** A merge that the model cannot read: its one line has no letter. */
export const unreadable = (id: string): Op => merge(id, String(1));

export const removeText = (id: string): Op => ({ op: "delete", collection: TEXTS, id });

/** A restore of a text, for when its counter is `ifRevision`. */
export const restore = (id: string, [revision, ifRevision]: [number, number]): Op => ({ op: "restore", collection: TEXTS, id, revision, ifRevision });

/** The params that read a text. */
export const text = (id: string): { scope: string; collection: string; id: string } => within(TEXTS, doc(id));

/** The params that read a text as a revision left it. */
export const textAt = (id: string, revision: number): object => ({ ...text(id), revision });

/** The state of a text, or of none: the base64 of its lines. */
export const stateOf = async (surface: Surface, params: object): Promise<string | undefined> => (await surface.ok(STATE_GET, params)).state;

/** The changes a commit of ops makes. */
export const changesOf = async (surface: Surface, ops: readonly Op[]): Promise<Change[]> => (await surface.ok(COMMIT, committing(ops))).commit.changes;

/** What the history of a text says of each revision but when it was made. */
export const historyOf = async (surface: Surface, id: string): Promise<unknown[]> =>
  (await surface.ok(HISTORY, text(id))).revisions.map(({ revision, deleted }) => [revision, deleted]);
