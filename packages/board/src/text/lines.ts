import type { BoardBox } from "@agentpages/protocol";
import { hashOfThing } from "@agentpages/things";
import { named } from "../plan/target.js";
import { ancestors, type BoardScene } from "../document/scene.js";
import type { BoardElement, BoardEnd, BoardLine } from "../elements/types.js";

const number = (n: number): string => String(Math.round(n));

export const boxText = (box: BoardBox | undefined): string => box === undefined ? "empty" : `${number(box.x)},${number(box.y)} ${number(box.w)}x${number(box.h)}`;

const endText = (end: BoardEnd): string => "element" in end ? end.element : `${number(end.x)},${number(end.y)}`;

const words = (text: string): string => {
  const letters = Array.from(text);
  return text === "" ? "" : ` ${JSON.stringify(letters.length > 80 ? `${letters.slice(0, 80).join("")}…` : text)}`;
};

/** Which ends of a line have a head, when it is not its end alone. */
const headText = ({ head }: BoardLine): string => (head === "end" ? "" : ` ${head}`);

const brief = (element: BoardElement): string => {
  switch (element.kind) {
    case "group": return "";
    case "pen": return ` ${element.color} ${String(element.points.split(" ").length)} points`;
    case "picture": return ` ${element.file}${words(element.alt)}`;
    case "line": return ` ${endText(element.from)} -> ${endText(element.to)}${headText(element)}${words(element.text)}`;
    case "shape": return ` ${element.shape} ${element.fill}${words(element.text)}`;
    case "text": return ` ${element.color}${words(element.text)}`;
    case "sticky": return ` ${element.fill}${words(element.text)}`;
  }
  return element;
};

export const lineOf = (scene: BoardScene, element: BoardElement): string => {
  const { id, kind } = element;
  const standing = named(scene.tree.standing, ["id", id]);
  const hash = hashOfThing(scene.tree, standing.thing);
  return `${"  ".repeat(ancestors(scene, id).length)}@${id} ${hash} ${kind} ${boxText(scene.boxes.get(id))}${brief(element)}`;
};

export const lines = (scene: BoardScene, ids: ReadonlySet<string>): string =>
  [...scene.elements.values()].filter(({ id }) => ids.has(id)).map((element) => lineOf(scene, element)).join("\n");
