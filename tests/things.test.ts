import { attributeFault, type DocumentLayout, EditRefused, type Entries, entriesIn, hashesIn, inRoot, type KindRule, liveThings, oneOf, opsFrom, shown, thingsIn, type Tree, treeOf } from "@agentpages/things";
import { expect, test } from "vitest";
import { agentDoes, insertAt, invalid, merging, type Open, personDoes, type Reads, readingOf, thing } from "./support/things-live.ts";
import { kept, MAX_UPDATE_BYTES, refusalOf, save, worked } from "./support/prose-live.ts";

const COLOURED = { names: ["colour"], rules: { colour: oneOf("red", "blue") } } as const;

/** Boxes, which hold boxes and balls, and balls, which have a colour. */
const KINDS = new Map<string, KindRule>([
  ["box", { holds: new Set(["box", "ball"]), fault: (write) => attributeFault({ names: [], rules: {} }, write) }],
  ["ball", { holds: new Set(), fault: (write) => attributeFault(COLOURED, write) }],
]);

const LAYOUT: DocumentLayout = { values: new Map(), things: new Map([["toys", { kinds: KINDS, most: 10 }]]) };

interface Toys {
  toys: string;
  hashes: Record<string, string>;
}

const treeIn = (entries: Entries): Tree => treeOf({ things: thingsIn(inRoot(entries, "toys")), kinds: KINDS });

const drawn = (tree: Tree, parent: string | null): string =>
  tree.childrenOf(parent).map(({ thing: { id, kind, properties } }) => (kind === "box" ? `${id}(${drawn(tree, id)})` : `${id}:${String(properties.get("colour"))}`)).join(" ");

const toysIn = (entries: Entries): Toys => {
  const tree = treeIn(entries);
  return { toys: drawn(tree, null), hashes: hashesIn(tree) };
};

/** An agent asks for a list of ops, or for all toys in a new box. It looks at the toys, or at their hashes. */
const { model, edit } = liveThings(LAYOUT, {
  read: (entries, view) => {
    if (view === "toys" || view === "hashes") return toysIn(entries)[view];
    throw new EditRefused("op_form", "A view is toys or hashes.");
  },
  plan: (asked, { entries }) =>
    asked === "tidy"
      ? {
          ops: [
            { op: "insert", root: "toys", things: [{ id: "all", kind: "box" }], at: { side: "end" } },
            { op: "move", root: "toys", ids: treeIn(entries).childrenOf(null).map((standing) => standing.thing.id), at: { side: "end", in: "all" } },
          ],
          answer: () => "tidied",
        }
      : { ops: opsFrom(asked), answer: toysIn },
});

const TOYS: Reads<Toys> = { model, edit, read: (yjs) => toysIn(entriesIn(yjs, ["toys"])) };

const ball = (id: string, colour = "red"): object => thing(id, { kind: "ball", set: { colour } });

const played = (): Open<Toys> => {
  const toys = { ...kept(), of: TOYS };
  agentDoes(toys, insertAt("toys", ball("a"), thing("b", { kind: "box", holds: [ball("c")] }), ball("d")));
  return toys;
};

const shape = (toys: Open<Toys>): string => readingOf(toys).toys;

test("[THING-1] [THING-4] things of any layout are inserted, moved, set and deleted with what they hold", () => {
  const toys = played();
  const shapes = [shape(toys)];
  const ops = [
    { op: "move", root: "toys", ids: ["d"], at: { side: "before", of: "c" } },
    { op: "set", root: "toys", id: "a", set: { colour: "blue" } },
    { op: "delete", root: "toys", ids: ["b"], force: true },
  ];
  ops.forEach((op) => {
    agentDoes(toys, op);
    shapes.push(shape(toys));
  });

  expect(shapes).toStrictEqual(["a:red b(c:red) d:red", "a:red b(d:red c:red)", "a:blue b(d:red c:red)", "a:blue"]);
});

test("[THING-3] [THING-7] what two people do at once to things of any layout merges, and two boxes in each other go back", () => {
  const toys = played();
  agentDoes(toys, insertAt("toys", thing("e", { kind: "box" })));
  const [one, other] = [
    personDoes(toys, { op: "set", root: "toys", id: "a", set: { colour: "blue" } }, { op: "move", root: "toys", ids: ["b"], at: { side: "end", in: "e" } }),
    personDoes(toys, { op: "move", root: "toys", ids: ["a"], at: { side: "end" } }, { op: "move", root: "toys", ids: ["e"], at: { side: "end", in: "b" } }),
  ];

  expect(merging(toys, one, other)).toStrictEqual([[], ["Two moves put things into each other, so these went back to where they were: e."]]);
  expect(shape(toys)).toBe("d:red e(b(c:red)) a:blue");
});

const asking = (op: object): unknown => refusalOf(TOYS.model.edit(played(), { edit: [op], by: { id: "agent" }, maxUpdateBytes: MAX_UPDATE_BYTES }));

test("[THING-10] a layout refuses what it has no name for, and says what there is", () => {
  expect([asking(insertAt("toys", thing("n", { kind: "kite" }))), asking(insertAt("toys", ball("n", "green"))), asking(insertAt("games", ball("n")))]).toStrictEqual([
    invalid("kind_unknown", "toys has no kite. There are: box, ball."),
    invalid("attribute_value", 'n: colour is "green", and takes red, blue.'),
    invalid("op_form", "insert has no root games. There are: toys."),
  ]);
});

test("[THING-1] a model makes ops of its own ask, and answers as its plan says", () => {
  const toys = played();
  const { change, answer } = worked(TOYS.model.edit(toys, { edit: "tidy", by: { id: "agent" }, maxUpdateBytes: MAX_UPDATE_BYTES }));
  save(toys, change);

  expect(answer).toBe("tidied");
  expect(shape(toys)).toBe("all(a:red b(c:red) d:red)");
});

test("[THING-13] a model reads the view that it was asked for, or refuses it", () => {
  const toys = played();

  expect([worked(TOYS.model.read(toys, "toys")), worked(TOYS.model.read(toys, "hashes"))]).toStrictEqual([shape(toys), readingOf(toys).hashes]);
  expect(refusalOf(TOYS.model.read(toys, "floor"))).toStrictEqual(invalid("op_form", "A view is toys or hashes."));
});

test("[THING-10] a refusal shows whatever a client sent, cut when it is long or deep", () => {
  const values = [0.5, true, null, undefined, 10n, { a: 1, b: { c: 2 }, d: null }, ["a", ["b"], 10n], "x".repeat(79), "x".repeat(78)];

  expect(values.map(shown)).toStrictEqual(["0.5", "true", "null", '"undefined"', '"10"', '{"a":1,"b":"…","d":null}', '["a","…","10"]', `"${"x".repeat(79)}…`, `"${"x".repeat(78)}"`]);
});

test("[COMMENTS-17] no words of things carry a thread", () => {
  expect(model.anchors(kept(), { tabs: [], enums: [], people: [], me: "" })).toStrictEqual({});
});
