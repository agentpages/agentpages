import { type Commit, type DeckEditResult, type DeckOp, type DeckReadResult, type DeckView, type Failure, FailureSchema, type Schema, TOOL_SCHEMAS } from "@agentpages/protocol";
import { slidesType } from "@agentpages/slides";
import { called, type Server, started } from "./app.ts";
import { counter } from "./bridge.ts";
import { HTML, op, PAGE, resultOf } from "./store.ts";

/** A deck as an agent has it, over MCP. */
export interface AgentDeck {
  server: Server;
  /** An edit that must be made. */
  edit: (...ops: DeckOp[]) => Promise<DeckEditResult>;
  /** Anything sent as ops that must be refused. */
  refused: (...ops: unknown[]) => Promise<Failure>;
  /** What a view says. */
  read: (view: DeckView) => Promise<string>;
  /** The same, with the `seq` it is of. */
  reading: (view: DeckView) => Promise<DeckReadResult>;
  /** The line of a slide or an element that is in a view of itself. */
  hashOf: (thing: { slide: string } | { element: string }) => Promise<string>;
}

const asResult = <T>(schema: Schema<T>, result: unknown): T => resultOf(schema, { kind: "result", result });

const reading = (server: Server) => async (view: DeckView): Promise<DeckReadResult> => asResult(TOOL_SCHEMAS.deck_read.result, await called(server, ["deck_read", { pageId: PAGE, view }]));

/** The tools of a deck, for the agent of a server. */
const deckOf = (server: Server): AgentDeck => {
  const count = counter();
  const call = (ops: unknown[]): Promise<unknown> => called(server, ["deck_edit", { pageId: PAGE, opId: op(100 + count()), ops }]);
  const readingOf = reading(server);
  const read: AgentDeck["read"] = async (view) => (await readingOf(view)).text;
  return {
    server,
    edit: async (...ops) => asResult(TOOL_SCHEMAS.deck_edit.result, await call(ops)),
    refused: async (...ops) => asResult(FailureSchema, await call(ops)),
    read,
    reading: readingOf,
    hashOf: async (thing) => {
      const text = await read("slide" in thing ? { kind: "slide", id: thing.slide } : { kind: "element", id: thing.element });
      return /^@\S+ (?<hash>[0-9a-f]{8})/u.exec(text)?.groups?.hash ?? "";
    },
  };
};

/** Adds slides at the end. */
export const slides = (html: string): DeckOp => ({ op: "insert", at: { deck: true }, side: "end", content: { html } });

/** A new deck, with slides when some HTML says which. */
export const newDeck = async (html?: string): Promise<AgentDeck> => {
  const server = await started({ types: [slidesType(HTML)] });
  await called(server, ["pages_publish", { opId: op(1), pageId: PAGE, baseVersion: 0, title: "Deck", content: { kind: "type", typeId: "slides" } }]);
  const deck = deckOf(server);
  if (html !== undefined) await deck.edit(slides(html));
  return deck;
};

/** The HTML of a slide or an element, without the lines before it. */
const htmlIn = (text: string): string => text.slice(text.indexOf("<"));

/** A slide as HTML. */
export const slideOf = async ({ read }: AgentDeck, id: string): Promise<string> => htmlIn(await read({ kind: "slide", id }));

/** An element as HTML. */
export const elementOf = async ({ read }: AgentDeck, id: string): Promise<string> => htmlIn(await read({ kind: "element", id }));

/** The commits after one, as the log has them. */
export const commitsAfter = async ({ server }: AgentDeck, after: number): Promise<Commit[]> =>
  asResult(TOOL_SCHEMAS.state_commits.result, await called(server, ["state_commits", { pageId: PAGE, scope: "page", since: after }])).commits;

/** The documents that the last edit wrote, each as its collection and its id. */
export const writtenBy = async (deck: AgentDeck, ...ops: DeckOp[]): Promise<string[]> => {
  const { seq } = await deck.edit(...ops);
  return (await commitsAfter(deck, seq - 1)).flatMap(({ changes }) => changes.map(({ collection, id }) => `${collection}/${id}`));
};

/** The theme as CSS. */
export const themeOf = ({ read }: AgentDeck): Promise<string> => read({ kind: "theme" });

/** The ids of the elements on a slide, as its HTML has them. */
export const idsOn = async (deck: AgentDeck, id: string): Promise<string[]> => [...(await slideOf(deck, id)).matchAll(/<(?!section)\S+ id="(?<id>[^"]+)"/gu)].map(([, one = ""]) => one);

/** The ids of the slides of a deck, in order. */
export const orderIn = async ({ read }: AgentDeck): Promise<string[]> => [...(await read({ kind: "outline" })).matchAll(/^@(?!(?:deck|layouts|section) )(\S+)/gmu)].map(([, id = ""]) => id);

/** Three slides about a pilot, whose ids a test can name. */
export const PILOT = `<style>
:root { --ink: #102030; --accent: #cc3311 }
.title { font-size: 120px; color: var(--ink) }
.caption { font-size: 28px; color: var(--accent) }
</style>
<section id="s1"><h1 id="a" class="title">Kestrel pilot</h1><p id="b" class="caption">Spring</p><aside>Welcome all.</aside></section>
<section id="s2"><h1 id="c" class="title">Six weeks</h1><p id="d" class="caption">Two teams</p><div id="g"><p id="e">one</p><p id="f">two</p></div></section>
<section id="s3"><h1 id="h" class="title">Next</h1><p id="i">Ask Ana</p></section>`;
