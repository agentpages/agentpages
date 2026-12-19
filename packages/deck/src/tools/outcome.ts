import type { DeckEdited } from "@agentpages/protocol";
import { changesText, type DeckChange } from "./changes.js";
import { mustHaveNames } from "./loose-names.js";
import { refusedFor } from "./refused.js";
import { touchedIn } from "./touched.js";
import { themeNotices } from "./theme-notices.js";

/** What an agent is told of an edit, or why the deck cannot be left as the edit leaves it. */
export const outcomeOf = (change: DeckChange): Pick<DeckEdited, "text" | "notices" | "slides"> => {
  mustHaveNames(change);
  const text = changesText(change);
  if (text === "") throw refusedFor("no_change", "This changes nothing: the deck is already what the ops make it. If that is what you want, it is done.");
  return { text, notices: themeNotices(change), slides: touchedIn(change) };
};
