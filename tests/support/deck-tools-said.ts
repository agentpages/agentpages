import { type DeckEditResult, type DeckView, type Failure, FailureSchema, TOOL_SCHEMAS, validate } from "@agentpages/protocol";
import { called } from "./app.ts";
import { counter } from "./bridge.ts";
import { type AgentDeck, idsOn, newDeck, orderIn, PILOT } from "./deck-tools.ts";
import { op, PAGE } from "./store.ts";
import { inTurn } from "./turns.ts";

const unhashed = (text: string): string => text.replaceAll(/\b[0-9a-f]{8}\b/gu, "hash");

const saidBy = ({ text, notices }: DeckEditResult): string => [text, ...notices.map((notice) => `notice: ${notice}`)].join("\n");

const refusalOf = ({ error, code = "", message, current }: Failure): string => [`${error} ${code}: ${message}`, ...(current === undefined ? [] : ["current:", current])].join("\n");

const answerIn = (answer: unknown): string => {
  const failed = validate(FailureSchema, answer);
  if (failed.ok) return refusalOf(failed.value);
  const done = validate(TOOL_SCHEMAS.deck_edit.result, answer);
  return done.ok ? saidBy(done.value) : JSON.stringify(answer);
};

const opIds = counter();

/** What an edit says, or why it is refused, with each hash as `hash`. */
export const outcomeOf = async ({ server }: AgentDeck, ops: unknown[]): Promise<string> =>
  unhashed(answerIn(await called(server, ["deck_edit", { pageId: PAGE, opId: op(1000 + opIds()), ops }])));

/** What a view shows, with each hash as `hash`. */
export const shownBy = async (deck: AgentDeck, view: DeckView): Promise<string> => unhashed(await deck.read(view));

/** What one edit of a new deck says, or why it is refused. */
export const editOf = async (ops: unknown[], html = PILOT): Promise<string> => outcomeOf(await newDeck(html), ops);

/** What each edit of a new deck says, one after the other. */
export const editsOf = async (edits: unknown[][], html = PILOT): Promise<string[]> => {
  const deck = await newDeck(html);
  return inTurn(edits, (ops) => outcomeOf(deck, ops));
};

/** Every id that a deck has: of its sections, its slides and their elements. */
const idsIn = async (deck: AgentDeck): Promise<string[]> => {
  const slides = await orderIn(deck);
  const sections = [...(await deck.read({ kind: "outline" })).matchAll(/^@section (\S+)/gmu)].map(([, id = ""]) => id);
  return [...sections, ...slides, ...(await Promise.all(slides.map((id) => idsOn(deck, id)))).flat()];
};

const MADE_UP = /^[a-z][a-z0-9]{4}$/u;

const wordAt = (text: string, id: string): number => text.search(new RegExp(`\\b${id}\\b`, "u"));

/** Texts in which each id that the deck made up is `new1`, `new2` and so on, in the order they first appear. */
export const withNewIds = async (deck: AgentDeck, { texts, had }: { texts: readonly string[]; had: readonly string[] }): Promise<string[]> => {
  const all = texts.join("\n");
  const made = (await idsIn(deck)).filter((id) => MADE_UP.test(id) && !had.includes(id) && wordAt(all, id) !== -1).toSorted((one, other) => wordAt(all, one) - wordAt(all, other));
  const names = made.map((id, at): [RegExp, string] => [new RegExp(`\\b${id}\\b`, "gu"), `new${String(at + 1)}`]);
  return texts.map((text) => names.reduce((named, [id, name]) => named.replaceAll(id, name), text));
};
