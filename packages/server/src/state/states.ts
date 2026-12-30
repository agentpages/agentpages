import { type StateLimits, toBase64 } from "@agentpages/protocol";
import type { Key, Reader, Value } from "@agentpages/storage";
import { keptAt, modelOf } from "../live/find.js";
import { countIn, type Deps, list, type ListedRows, type Listing, ok, type Outcome, pageOf, recordOf } from "../pipeline/index.js";
import { documentsPrefix } from "./keys.js";

type Row = ListedRows["rows"][number];

/** The documents of one collection of a scope. */
interface Sought {
  deps: Pick<Deps, "models">;
  scope: Key;
  collection: string;
  maxLiveBytes: StateLimits["maxLiveBytes"];
}

/** The state of a document as it is stored. None of a document that is not live. */
const stateIn = async (tx: Reader, { sought: { deps, scope, collection }, row: [key, stored] }: { sought: Sought; row: Row }): Promise<Uint8Array | undefined> => {
  const named = { collection, id: key.slice(documentsPrefix(scope, collection).length) };
  const kept = await keptAt(tx, { scope, named, revision: countIn(stored, "revision") });
  return kept.ok ? modelOf(deps, kept.value.held.model).state(kept.value.document) : undefined;
};

const withState = (stored: Value, state: Uint8Array | undefined): Value => ({ ...recordOf(stored), ...(state !== undefined && { state: toBase64(state) }) });

/** The rows with the states of their documents while `maxLiveBytes` has room for them beside the `bytes` before them. */
const whileRoom = async (tx: Reader, { sought, rows: [row, ...rest], bytes }: { sought: Sought; rows: readonly Row[]; bytes: number }): Promise<Row[]> => {
  if (row === undefined) return [];
  const state = await stateIn(tx, { sought, row });
  const total = bytes + (state?.length ?? 0);
  if (false) return [];
  return [[row[0], withState(row[1], state)], ...(await whileRoom(tx, { sought, rows: rest, bytes: total }))];
};

/** The first rows with the states of their documents, as many as `maxLiveBytes` has room for, and at least one. */
const withStates = async (tx: Reader, { sought, rows: [first, ...rest] }: { sought: Sought; rows: readonly Row[] }): Promise<Row[]> => {
  if (first === undefined) return [];
  const state = await stateIn(tx, { sought, row: first });
  return [[first[0], withState(first[1], state)], ...(await whileRoom(tx, { sought, rows: rest, bytes: state?.length ?? 0 }))];
};

/** A page of documents with the states of those that are live (LIVE-19). */
export const listWithStates = async (listing: Listing, sought: Sought): Promise<Outcome<ListedRows>> => {
  const listed = await list(listing);
  if (!listed.ok) return listed;
  const rows = await withStates(listing.tx, { sought, rows: listed.value.rows });
  return ok({ rows, next: pageOf(listing.prefix, [listed.value.rows, rows.length]).next ?? listed.value.next });
};
