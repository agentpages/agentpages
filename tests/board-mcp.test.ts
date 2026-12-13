import type { Client } from "@modelcontextprotocol/client";
import { expect, test } from "vitest";
import { agentOf, started } from "./support/app.ts";
import { BOARD_PAGE, drawing, looking } from "./support/board-tools.ts";
import { saying } from "./support/deck-live.ts";
import { isObject } from "./support/json.ts";
import { spec } from "./support/spec.ts";
import { inTurn } from "./support/store.ts";

type Call = [string, unknown];

interface Told {
  isError: boolean;
  said: Record<string, unknown>;
}

const told = async (agent: Client, [name, input]: Call): Promise<Told> => {
  const { isError = false, structuredContent } = await agent.callTool({ name, arguments: isObject(input) ? input : {} });
  return { isError, said: isObject(structuredContent) ? structuredContent : {} };
};

const done = async (agent: Client, request: Call): Promise<Record<string, unknown>> => {
  const { isError, said } = await told(agent, request);
  if (isError) throw new Error(JSON.stringify(said));
  return said;
};

/** Two agents of one person, at a board of theirs. */
const atBoard = async (...ops: object[]): Promise<[Client, Client]> => {
  const server = await started();
  const [agent, other] = [await agentOf(server), await agentOf(server, "2025-11-25")];
  await inTurn([...BOARD_PAGE, ...(ops.length > 0 ? [drawing(20, ...ops)] : [])], (request) => done(agent, request));
  return [agent, other];
};

const box = (id: string, text: string): object => ({ id, kind: "shape", text });

const round = (id: string, text: string): object => ({ ...box(id, text), shape: "ellipse" });

const asking = (id: string, text: string): object => ({ ...box(id, text), shape: "diamond" });

const line = (from: string, to: string): object => ({ kind: "line", id: `${from}-${to}`, from, to });

const arrow = (text: string, ends: [string, string]): object => ({ ...line(...ends), head: "end", text });

/** How a shop handles an order: 12 boxes, with their last step named first. */
const ORDER = {
  op: "insert",
  elements: [
    round("closed", "Order closed"),
    round("placed", "Order placed"),
    asking("stock", "In stock?"),
    box("backorder", "Tell the customer when it will be back and put the order on the waiting list"),
    box("restock", "Order from supplier"),
    box("charge", "Charge the card"),
    asking("paid", "Paid?"),
    box("ask", "Ask for another card"),
    box("pack", "Pack"),
    box("label", "Print the label"),
    box("ship", "Ship"),
    box("notify", "Send the tracking number"),
    line("placed", "stock"),
    arrow("yes", ["stock", "charge"]),
    arrow("no, or not enough", ["stock", "backorder"]),
    line("backorder", "restock"),
    line("charge", "paid"),
    arrow("yes", ["paid", "pack"]),
    arrow("no", ["paid", "ask"]),
    line("pack", "label"),
    line("label", "ship"),
    line("ship", "notify"),
    line("notify", "closed"),
  ],
  arrange: { as: "flow" },
};

test("[BOARD-27] [BOARD-31] [WHITEBOARD-10] an agent draws a diagram of 12 boxes with one call and has nothing to mend", async () => {
  const [agent] = await atBoard();
  const drawn = await done(agent, drawing(2, ORDER));

  expect(drawn.findings).toStrictEqual({ shown: [], more: 0 });
  expect(String(drawn.text).replaceAll(/(?<=@\S+ )\w{8}/gu, "hash")).toMatchInlineSnapshot(`
    "@closed hash shape 2577,71 160x80 ellipse none "Order closed"
    @placed hash shape 0,71 160x80 ellipse none "Order placed"
    @stock hash shape 240,71 160x80 diamond none "In stock?"
    @backorder hash shape 583,0 400x102 rect none "Tell the customer when it will be back and put the order on the waiting list"
    @restock hash shape 1063,11 233x80 rect none "Order from supplier"
    @charge hash shape 689,142 189x80 rect none "Charge the card"
    @paid hash shape 1100,131 160x80 diamond none "Paid?"
    @ask hash shape 1376,11 244x80 rect none "Ask for another card"
    @pack hash shape 1418,131 160x80 rect none "Pack"
    @label hash shape 1700,71 189x80 rect none "Print the label"
    @ship hash shape 1969,71 160x80 rect none "Ship"
    @notify hash shape 2209,71 288x80 rect none "Send the tracking number"
    @placed-stock hash line 164,111 72x0 placed -> stock none
    @stock-charge hash line 385,121 300x46 stock -> charge end "yes"
    @stock-backorder hash line 388,77 192x25 stock -> backorder end "no, or not enough"
    @backorder-restock hash line 987,51 72x0 backorder -> restock none
    @charge-paid hash line 882,173 218x6 charge -> paid none
    @paid-pack hash line 1264,171 150x0 paid -> pack end "yes"
    @paid-ask hash line 1229,92 159x60 paid -> ask end "no"
    @pack-label hash line 1582,131 114x23 pack -> label none
    @label-ship hash line 1893,111 72x0 label -> ship none
    @ship-notify hash line 2133,111 72x0 ship -> notify none
    @notify-closed hash line 2501,111 72x0 notify -> closed none"
  `);
});

const linesIn = ({ text }: Record<string, unknown>): string[] => String(text).split("\n");

/** What each line of an answer says first: the id, with what came of it where it says so. */
const namesIn = (answer: Record<string, unknown>): string[] => linesIn(answer).map((said) => /^(?:\w+ )?@\S+/u.exec(said)?.[0] ?? "");

/** The hash of the first element that an answer says. */
const hashIn = (answer: Record<string, unknown>): string => /^@\w+ (\w+)/mu.exec(String(answer.text))?.[1] ?? "";

const findingsIn = ({ findings }: Record<string, unknown>): unknown => (isObject(findings) ? findings.shown : undefined);

test("[BOARD-27] [BOARD-28] an agent changes a diagram, mends what it is told of, and the other asks what is new", async () => {
  const [agent, other] = await atBoard(ORDER);
  const retried = await done(agent, drawing(2, { op: "insert", elements: [arrow("try again", ["ask", "charge"])] }));
  const mended = await done(agent, drawing(3, { op: "place", target: { element: "ask" }, at: { beside: "paid", side: "below" } }, { op: "set", target: { element: "ship" }, set: { text: "Hand to the courier", fill: "green" } }));
  const ifHash = hashIn(await done(agent, looking({ kind: "element", id: "closed" })));
  await done(agent, drawing(4, { op: "delete", target: { element: "closed" }, ifHash }));
  const news = await done(other, looking({ kind: "since", seq: 1 }));

  expect(retried.findings).toStrictEqual({ shown: [{ finding: "line_crosses", line: "ask-charge", element: "restock" }], more: 0 });
  expect(mended).toMatchObject({ seq: 3, findings: { shown: [], more: 0 } });
  expect(namesIn(mended)).toStrictEqual(["@ask", "@ship"]);
  expect(news.seq).toBe(4);
  expect(namesIn(news)).toStrictEqual(["changed @ask", "changed @ship", "changed @paid-ask", "new @ask-charge", "gone @closed", "gone @notify-closed"]);
});

const note = (id: string, kind = "sticky"): object => ({ id, kind });

const into = (id: string): object => ({ op: "insert", elements: [note("new")], in: id });

const inserting = (element: object): object => ({ op: "insert", elements: [element] });

/** An edit of a board of a note, a pen stroke and a group in a group, that is refused with each code of section 5.9. */
const REFUSED: Record<string, object> = {
  target_none: { op: "set", target: { element: "nobody" }, set: { text: "x" } },
  id_taken: inserting(note("a")),
  attribute_unknown: inserting({ ...note("new"), shape: "rect" }),
  attribute_missing: inserting({ ...note("new", "line"), from: "a" }),
  end_unfit: inserting({ ...note("new", "line"), from: "a", to: "g" }),
  file_none: inserting({ ...note("new", "picture"), file: "photo" }),
  parent_unfit: into("a"),
  parent_cycle: { op: "move", target: { element: "g" }, to: { element: "inner" }, side: "end" },
  at_twice: { op: "insert", elements: [{ ...note("new"), at: [0, 0] }], arrange: { as: "row" } },
  guard_missing: { op: "delete", target: { element: "a" } },
  guard_mismatch: { op: "delete", target: { element: "a" }, ifHash: "00000000" },
  limit: { op: "insert", elements: Array.from({ length: 5000 }, () => ({ kind: "sticky" })) },
};

const refusedWith = (code: string): object => REFUSED[code] ?? {};

const [, TABLE = ""] = spec.split("`[BOARD-6]`");

/** The codes of section 5.9, each with the error it comes with. */
const CODES = [...(TABLE.split("\n- ")[0] ?? "").matchAll(/^\| `(\w+)` \| `(\w+)` \|/gmu)].map(([, code = "", error = ""]) => ({ code, error }));

test("[BOARD-6] every code that the spec has is one that the tests ask for", () => {
  expect(CODES.map(({ code }) => code)).toStrictEqual(Object.keys(REFUSED));
});

test.each(CODES)("[BOARD-6] [BOARD-2] an agent is told $code whole, and nothing of its edit is made", async ({ code, error }) => {
  const [agent] = await atBoard({ op: "insert", elements: [note("a"), { ...note("g", "group"), holds: [note("inner", "group")] }] });
  const before = await done(agent, looking({ kind: "board" }));
  const refused = await told(agent, drawing(2, { op: "set", target: { element: "a" }, set: { text: "first" } }, refusedWith(code)));

  expect(refused).toMatchObject({ isError: true, said: { error, code, opIndex: 1, message: saying(/^ops\[1\] \w+ .+\.$/u) } });
  await expect(done(agent, looking({ kind: "board" }))).resolves.toStrictEqual(before);
});

/** One of two agents, by turns, draws a note. */
const draws = (index: number, [agent, other]: [Client, Client]): Promise<Record<string, unknown>> =>
  done(index % 2 === 0 ? agent : other, drawing(2 + index, inserting(note(`n${String(index)}`))));

test("[BOARD-2] [BOARD-28] what two agents draw at once is all there, and both read the same", async () => {
  const [agent, other] = await atBoard();
  const turns = Array.from({ length: 12 }, (_, index) => index);
  const edits = await Promise.all(turns.map((index) => draws(index, [agent, other])));
  const [one, two] = [await done(agent, looking({ kind: "board" })), await done(other, looking({ kind: "board" }))];

  expect(edits.map(({ seq }) => Number(seq)).toSorted((before, after) => before - after)).toStrictEqual(turns.map((index) => index + 1));
  expect(edits.flatMap(findingsIn)).toStrictEqual([]);
  expect(one).toStrictEqual(two);
  expect(new Set(namesIn(one).slice(1))).toStrictEqual(new Set(turns.map((index) => `@n${String(index)}`)));
});

test("[BOARD-5] [BOARD-6] of two agents at once one takes an id, and one who deletes what the other changed is refused", async () => {
  const [agent, other] = await atBoard(inserting(note("a")));
  const ifHash = hashIn(await done(agent, looking({ kind: "board" })));
  const both = await Promise.all([told(agent, drawing(2, inserting(note("b")))), told(other, drawing(3, inserting(note("b"))))]);
  await done(other, drawing(4, { op: "set", target: { element: "a" }, set: { text: "Keep this" } }));
  const refused = await told(agent, drawing(5, { op: "delete", target: { element: "a" }, ifHash }));

  expect(new Set(both.map(({ said }) => said.code))).toStrictEqual(new Set(["id_taken", undefined]));
  expect(refused.said).toMatchObject({ code: "guard_mismatch", error: "Conflict" });
});
