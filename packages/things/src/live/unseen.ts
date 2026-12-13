import { changedKeys, type Entries, inRoot } from "../entries/entries.js";
import { type DocumentLayout, namedBy, thingsIn } from "../things/things.js";

type Root = ReadonlyMap<string, unknown>;

/** The things that were gone before a merge and still are, and that it changes. */
const changedGone = ([was, now]: [Root, Root]): string[] => {
  const [before, after] = [thingsIn(was), thingsIn(now)];
  const changed = new Set(changedKeys([was, now]).map((key) => namedBy(key)[0]));
  return [...changed].filter((id) => before.get(id)?.isGone === true && after.get(id)?.isGone === true);
};

/** What a merge changes that nobody will see, in words: whoever wrote it did not know that the thing was gone. */
export const unseen = ({ things }: DocumentLayout, [was, now]: [Entries, Entries]): string[] => {
  const ids = [...things.keys()].flatMap((root) => changedGone([inRoot(was, root), inRoot(now, root)]));
  return ids.length === 0 ? [] : [`Somebody had removed these, or moved them out of here, before this change of them came, so it shows nowhere: ${ids.join(", ")}.`];
};
