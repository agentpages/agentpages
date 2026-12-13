import type { BoardTarget } from "@agentpages/protocol";
import { EditRefused, shown } from "@agentpages/things";
import type { Board } from "../document/board.js";
import { ancestors, includingMembers } from "../document/scene.js";
import type { BoardElement } from "../elements/types.js";

export const named = <T>(items: ReadonlyMap<string, T>, [field, id]: [string, string]): T => {
  const element = items.get(id);
  if (element !== undefined) return element;
  const ids = [...items.keys()].slice(0, 10);
  throw new EditRefused("target_none", `${field} received ${shown(id)}. Name an element on the board. ${ids.length === 0 ? "The board is empty." : `Some ids are ${ids.join(", ")}.`}`);
};

export const required = (board: Board, ref: [string, string]): BoardElement => named(board.elements, ref);

export const says = (element: BoardElement, text: string): boolean => {
  const words = "text" in element ? element.text : "alt" in element ? element.alt : undefined;
  return words !== undefined && words.toLowerCase().includes(text.toLowerCase());
};

type Where = Extract<BoardTarget, { where: unknown }>["where"];

const matches = (element: BoardElement, { kind, fill, text }: Where): boolean =>
  (kind === undefined || kind === element.kind) && (fill === undefined || ("fill" in element && element.fill === fill)) && (text === undefined || says(element, text));

export const targets = (board: Board, target: BoardTarget): string[] => {
  if ("element" in target) return [required(board, ["target.element", target.element]).id];
  if ("elements" in target) return [...new Set(target.elements)].map((id) => required(board, ["target.elements", id]).id);
  const group = target.where.in;
  if (group !== undefined) required(board, ["where.in", group]);
  return [...board.elements.values()].filter((element) => matches(element, target.where) && (group === undefined || ancestors(board, element.id).includes(group))).map(({ id }) => id);
};

/** Refuses to place a line that only follows what it is bound to, when neither of those moves. */
export const mustMove = (board: Board, ids: string[]): void => {
  const selected = new Set(ids);
  const moving = new Set(ids.flatMap((id) => includingMembers(board, id)));
  for (const line of board.elements.values()) {
    if (!selected.has(line.id) || line.kind !== "line" || "x" in line.from || "x" in line.to) continue;
    const [from, to] = [line.from.element, line.to.element];
    if (!moving.has(from) && !moving.has(to)) throw new EditRefused("end_unfit", `${line.id} is a line from ${from} to ${to} and goes where they go. Place one of them, or set from or to.`);
  }
};
