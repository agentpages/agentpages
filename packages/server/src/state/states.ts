import { type StateLimits, toBase64 } from "@agentpages/protocol";
import type { Key, Reader, Value } from "@agentpages/storage";
import { keptAt, modelOf } from "../live/find.js";
import { countIn, type Deps, inTurn, list, type ListedRows, type Listing, ok, type Outcome, recordOf } from "../pipeline/index.js";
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

/** The first rows with the states of their documents, as many as `maxLiveBytes` has room for, and at least one. */
const withStates = async (tx: Reader, { sought, rows }: { sought: Sought; rows: readonly Row[] }): Promise<Row[]> => {
  let bytes = 0;
  const read = await inTurn(rows, async (row): Promise<Row[]> => {
    if (bytes > sought.maxLiveBytes) return [];
    const state = await stateIn(tx, { sought, row });
    bytes += state?.length ?? 0;
    return bytes > sought.maxLiveBytes && row !== rows[0] ? [] : [[row[0], withState(row[1], state)]];
  });
  return read.flat();
};

/** A page of documents with the states of those that are live (LIVE-19). */
export const listWithStates = async (listing: Listing, sought: Sought): Promise<Outcome<ListedRows>> => {
  const listed = await list(listing);
  if (!listed.ok) return listed;
  const rows = await withStates(listing.tx, { sought, rows: listed.value.rows });
  if (rows.length === listed.value.rows.length) return ok({ ...listed.value, rows });
  const cut = await list({ ...listing, paging: { ...listing.paging, limit: rows.length } });
  return cut.ok ? ok({ ...cut.value, rows }) : cut;
};
