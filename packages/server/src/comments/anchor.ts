import { type DocAnchor, type DocCommenting, MAIN, type Thread } from "@agentpages/protocol";
import type { Tx } from "@agentpages/storage";
import { tabOf } from "../documents/text.js";
import { edited } from "../live/edit.js";
import type { Page } from "../pages/records.js";
import { type Context, ok, type Outcome, refuse } from "../pipeline/index.js";

interface Anchoring {
  opId: string;
  quote?: string;
  tab?: string;
  anchor?: DocAnchor;
}

/** Where a thread is on a document: the words its anchor names carry its mark, put on in the same transaction. */
type Placed = Pick<Thread, "quote" | "anchor">;

const quoteOf = (answer: unknown): string => (typeof answer === "object" && answer !== null && "quote" in answer ? String(answer.quote) : "");

/** What cannot be sent together. */
const wrongIn = ({ tab, anchor, quote }: Anchoring): string | undefined => {
  if (anchor === undefined) return tab === undefined ? undefined : "`tab` is where the `anchor` is: send both, or neither.";
  return quote === undefined ? undefined : "A comment has a quote or an anchor, not both: the anchor quotes its words.";
};

/** Section 5.4 of the spec: puts the mark of a thread on the words of its anchor, and quotes them. */
export const placed = async (tx: Tx, context: Context<Anchoring, Page>): Promise<Outcome<Placed>> => {
  const { tab, anchor, quote } = context.params;
  const wrong = wrongIn(context.params);
  if (wrong !== undefined) return refuse({ error: "InvalidParams", message: wrong });
  if (anchor === undefined) return ok(quote === undefined ? {} : { quote });
  const limits = context.deps.capability.state;
  const text = await tabOf(tx, { deps: context.deps, page: context.target, tab: tab ?? MAIN });
  if (!text.ok) return text;
  if (limits === undefined) return refuse({ error: "InvalidParams", message: "This Store keeps no documents." });
  const { named, names } = text.value;
  const made = await edited(tx, { context, limits, named, edit: { thread: context.params.opId, anchor, names } satisfies DocCommenting });
  return made.ok ? ok({ quote: quoteOf(made.value.answer), anchor: named }) : made;
};

