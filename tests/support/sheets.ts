import { attributeFault, type DocumentLayout, type Entries, entriesIn, hashesIn, hashOfAll, inRoot, type KindRule, type LiveThings, liveThings, ONLY_TRUE, oneOf, opsFrom, type PropertyFault, type PropertyWrite, thingsIn, type Tree, treeOf, valueFault, wholeFrom, written } from "@agentpages/things";
import { kept } from "./prose-live.ts";
import { agentDoes, insertAt, type Open, type Reads, readingOf, thing } from "./things-live.ts";

/** A thing on a sheet, with what was set of it. */
export interface Held {
  id: string;
  kind: string;
  set: Record<string, unknown>;
  children: Held[];
}

/** What a sheet says: what was set of itself, what is on it, and the hashes of all of that and of each. */
export interface SheetReading {
  set: Record<string, unknown>;
  elements: Held[];
  hash: string;
  hashes: Record<string, string>;
}

const COLOR = written("#[0-9a-f]{6}", "a colour such as #112233");
const LENGTH = written("-?\\d+px", "a length such as 4px");

const LOOK = new Map([["color", COLOR], ["line-color", COLOR], ["top", LENGTH], ["left", LENGTH], ["right", LENGTH]]);

const RULES = { tag: oneOf("h1", "p"), step: wholeFrom(1, 99), pinned: ONLY_TRUE };

/** What is wrong with a property of a thing, of its look or an attribute. */
const faultOf = (names: readonly (keyof typeof RULES)[], write: PropertyWrite): PropertyFault | undefined => {
  const rule = LOOK.get(write[0]);
  return rule === undefined ? attributeFault({ names, rules: RULES }, write) : valueFault({ code: "style_value", rule }, write);
};

const OF_SHEETS = { background: COLOR, width: LENGTH, pinned: ONLY_TRUE };

const HOLDS: Record<string, string[]> = { text: [], group: ["text", "group", "shape", "line"], shape: ["text", "group", "shape", "line"], line: [] };

const KINDS = new Map<string, KindRule>(
  Object.entries(HOLDS).map(([kind, holds]) => [kind, { holds: new Set(holds), fault: (write) => faultOf(kind === "text" ? ["tag", "step", "pinned"] : ["step", "pinned"], write) }]),
);

const layoutOf = (most: number): DocumentLayout => ({
  values: new Map([["sheet", (write) => attributeFault({ names: ["background", "width", "pinned"], rules: OF_SHEETS }, write)]]),
  things: new Map([["elements", { kinds: KINDS, most }]]),
});

const heldIn = (tree: Tree, parent: string | null): Held[] =>
  tree.childrenOf(parent).filter((standing) => KINDS.has(standing.thing.kind)).map(({ thing: { id, kind, properties } }) => ({
    id,
    kind,
    set: Object.fromEntries([...properties].filter(([name]) => name !== "kind" && name !== "place")),
    children: heldIn(tree, id),
  }));

const sheetIn = (entries: Entries): SheetReading => {
  const own = inRoot(entries, "sheet");
  const tree = treeOf({ things: thingsIn(inRoot(entries, "elements")), kinds: KINDS });
  return { set: Object.fromEntries(own), elements: heldIn(tree, null), hash: hashOfAll(tree, own), hashes: hashesIn(tree) };
};

/** Documents of sheets, each of at most so many things: a model with both kinds of roots, and no more than tests need. */
export const sheetsOf = (most: number): LiveThings => liveThings(layoutOf(most), { read: sheetIn, plan: (asked) => ({ ops: opsFrom(asked), answer: sheetIn }) });

export const SHEETS: Reads<SheetReading> = { ...sheetsOf(40), read: (yjs) => sheetIn(entriesIn(yjs, ["sheet", "elements"])) };

/** A sheet with some things on it. */
export const sheetWith = (...things: object[]): Open<SheetReading> => {
  const sheet = { ...kept(), of: SHEETS };
  agentDoes(sheet, insertAt("elements", ...things));
  return sheet;
};

/** A sheet with `a`, the group `g` that holds `b` and `c`, and `d`. */
export const grouped = (): Open<SheetReading> => sheetWith(thing("a"), thing("g", { kind: "group", holds: [thing("b"), thing("c")] }), thing("d"));

/** Things and what they hold, such as `a g(b c) d`. */
export const shapeOf = (held: readonly Held[]): string => held.map(({ id, children }) => (children.length === 0 ? id : `${id}(${shapeOf(children)})`)).join(" ");

export const shape = (sheet: Open<SheetReading>): string => shapeOf(readingOf(sheet).elements);
