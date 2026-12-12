import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import { asAgent, type Typist } from "./doc-company.ts";
import { fence } from "./documents.ts";
import { actingAsAgent } from "./play-agent.ts";
import type { Act } from "./play-people.ts";
import { below, newWord, type Play } from "./play.ts";
import { PAGE, uuid } from "./store.ts";

interface Place {
  node: Node;
  pos: number;
}

/** The blocks of one type that a person sees, with where they are. */
const placesOf = ({ opened: { view } }: Typist, type: string): Place[] => {
  const places: Place[] = [];
  view.state.doc.forEach((node, pos) => {
    if (node.type.name === type) places.push({ node, pos });
  });
  return places;
};

/** Puts a block with no text between two blocks of a person. */
const inserting =
  (type: string, attrsOf: (play: Play) => Record<string, unknown>): Act =>
  (play, { opened: { view } }) => {
    const { doc, schema } = view.state;
    const before = doc.children.slice(0, below(play.random, doc.childCount + 1));
    const pos = before.reduce((sum, { nodeSize }) => sum + nodeSize, 0);
    const node = schema.nodes[type]?.create(attrsOf(play));
    if (node !== undefined) view.dispatch(view.state.tr.insert(pos, node));
  };

/** Does something to one of the blocks of a type that a person sees. */
const changing =
  (type: string, change: (play: Play, at: Place & { edit: Transaction }) => void): Act =>
  (play, person) => {
    const places = placesOf(person, type);
    const place = places[below(play.random, places.length)];
    const { view } = person.opened;
    if (place === undefined) return;
    const edit = view.state.tr;
    change(play, { ...place, edit });
    view.dispatch(edit);
  };

/** Sets an attribute, as the controls of a picture do. */
const setting = (type: string, setOf: (play: Play) => [string, unknown]): Act =>
  changing(type, (play, { pos, edit }) => { edit.setNodeAttribute(pos, ...setOf(play)); });

const removing = (type: string): Act => changing(type, (_, { node, pos, edit }) => { edit.delete(pos, pos + node.nodeSize); });

const numberIn = ({ random }: Play): number => 100 + below(random, 900);

/** What a person does to the pictures, the pages in frames and the visuals of a document. */
export const VISUAL_ACTS: readonly Act[] = [
  inserting("picture", ({ random }) => ({ file: `shot-${String(below(random, 1e9))}`, alt: "A shot" })),
  inserting("embed", (play) => ({ url: `https://pages.test/p/${String(numberIn(play))}` })),
  setting("picture", (play) => ["width", numberIn(play)]),
  setting("picture", (play) => ["caption", `Caption ${String(numberIn(play))}`]),
  setting("picture", ({ random }) => ["align", [null, "center", "right"][below(random, 3)]]),
  setting("textblock", ({ random }) => ["language", ["csv", "markdown", "chart", "ts"][below(random, 4)]]),
  removing("picture"),
  removing("embed"),
];

/** The blocks of one type that a person sees, each by what it shows. */
export const shownIn = (person: Typist, type: string): unknown[] => placesOf(person, type).map(({ node }): unknown => node.attrs.file ?? node.attrs.url);

/** The file that an agent shows again and again. */
export const STORED = "shot-stored";

/** An agent writes visuals, pictures and pages in frames, and sets the pictures it reads. */
export const drawAsAgent = async (play: Play): Promise<void> => {
  await asAgent(play.doc, ["files_put", { pageId: PAGE, opId: uuid(4998), id: STORED, name: STORED, mimeType: "image/png", blob: "UE5H" }]);
  await actingAsAgent({
    takes: false,
    opsOf: (_, blocks) => {
      const target = { blocks: [blocks[below(play.random, blocks.length)]?.id ?? "none"] };
      const [word, more] = [newWord(play).join(""), newWord(play).join("")];
      const insert = (markdown: string): DocOp => ({ op: "insert", at: target, side: "after", content: { markdown } });
      return [
        insert(fence("csv", `${word},${more}\n1,2`)),
        insert(fence("svg", `<svg viewBox="0 0 9 9"><text id="a">${word}</text><text id="b">${more}</text></svg>`)),
        insert(`![A shot](file:${STORED} "One")\n\n${word} ${more}`),
        insert(`::page{url="https://pages.test/p/${String(numberIn(play))}"}\n\n${word} ${more}`),
        { op: "set", target, width: numberIn(play), caption: "Two" },
        { op: "set", target, align: "center", alt: "Set" },
      ];
    },
  })(play);
};
