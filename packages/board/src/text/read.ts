import { BoardLookSchema, type BoardLook } from "@agentpages/protocol";
import { type Entries, entriesIn, hashOfAll } from "@agentpages/things";
import * as Y from "yjs";
import { type BoardScene, ELEMENTS, sceneOf } from "../document/scene.js";
import { checked } from "../document/validate.js";
import { boxAround } from "../geometry/box.js";
import { lineEnds } from "../geometry/ends.js";
import { boundTo, intersects, touches } from "../geometry/intersection.js";
import { required, says } from "../plan/target.js";
import { boxText, lineOf } from "./lines.js";

const all = (scene: BoardScene): string[] => {
  const { elements, boxes, tree } = scene;
  const header = `board ${hashOfAll(tree, new Map())} ${String(elements.size)} elements box ${boxText(boxAround([...boxes.values()]))}`;
  return [header, ...[...elements.values()].map((element) => lineOf(scene, element))];
};

const detail = (scene: BoardScene, id: string): string[] => {
  const element = required(scene, ["id", id]);
  const bound = [...scene.elements.values()].filter((item) => item.kind === "line" && boundTo(item, id));
  return [lineOf(scene, element), JSON.stringify(element), ...bound.map((line) => lineOf(scene, line))];
};

const place = (scene: BoardScene, id: string): string => JSON.stringify(scene.tree.standing.get(id)?.thing.place);

const since = (scene: BoardScene, was: Uint8Array[]): string[] => {
  const doc = new Y.Doc();
  for (const part of was) Y.applyUpdate(doc, part);
  const before = sceneOf(entriesIn(doc, [ELEMENTS]));
  const result: string[] = [];
  for (const element of scene.elements.values()) {
    const { id } = element;
    const old = before.elements.get(id);
    const line = lineOf(scene, element);
    if (old === undefined) result.push(`new ${line}`);
    else if (lineOf(before, old) !== line || place(before, id) !== place(scene, id)) result.push(`changed ${line}`);
  }
  for (const id of before.elements.keys()) {
    if (!scene.elements.has(id)) result.push(`gone @${id}`);
  }
  return result;
};

const viewOf = (scene: BoardScene, view: BoardLook): string[] => {
  switch (view.kind) {
    case "board": return all(scene);
    case "element": return detail(scene, view.id);
    case "since": return since(scene, view.was);
    case "search": return [...scene.elements.values()].filter((element) => says(element, view.text)).map((element) => lineOf(scene, element));
    case "region": return [...scene.elements.values()].flatMap((element) => {
      if (element.kind === "line") {
        const ends = lineEnds(element, (id) => scene.elements.get(id));
        return ends && intersects(ends, [view.box, true]) ? [lineOf(scene, element)] : [];
      }
      const box = scene.boxes.get(element.id);
      return box !== undefined && touches(view.box, box) ? [lineOf(scene, element)] : [];
    });
  }
  return view;
};

export const read = (entries: Entries, input: unknown): { text: string } => ({ text: viewOf(sceneOf(entries), checked(BoardLookSchema, input)).join("\n") });
