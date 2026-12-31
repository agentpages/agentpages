import { createSlideDocument, type ElementContent, type NewThing, thingsFrom } from "@agentpages/deck";
import * as v from "valibot";
import * as Y from "yjs";
import { wordsOfText } from "../../draw/title.js";
import { contentIn, type Contents } from "../../words/words.js";
import { ELEMENTS } from "../act/act.js";
import type { Copied } from "../step/copies.js";
import { clipOf, pasteStep } from "../step/paste.js";
import type { EditedSlide } from "./edited-slide.js";
import type { StageParts } from "./under.js";

/** The type under which elements are on the clipboard. */
const CLIP_TYPE = "application/x-agentpages-elements";

const ClipSchema = v.pipe(v.string(), v.parseJson(), v.strictObject({ things: v.unknown(), contents: v.record(v.string(), v.unknown()) }));

const textOf = ({ things, contents }: Copied): string => JSON.stringify({ things, contents: Object.fromEntries(contents) });

/** Whether a slide can have some things: what is on a clipboard may come from anywhere. */
const areAllowed = (things: NewThing[], random: () => number): boolean =>
  createSlideDocument({ maxElements: Infinity }).edit(new Y.Doc(), { ops: [{ op: "insert", root: ELEMENTS, things, at: { side: "end" } }], random }).ok;

/** What elements on a clipboard hold, without what none may. */
const contentsIn = (held: Record<string, unknown>): Contents =>
  new Map(Object.entries(held).flatMap(([id, data]): [string, ElementContent][] => {
    const content = contentIn(data);
    return content === undefined ? [] : [[id, content]];
  }));

/** Elements from the text of a clipboard. Undefined when it has none. */
const clipFrom = (text: string, random: () => number): Copied | undefined => {
  const read = v.safeParse(ClipSchema, text);
  const things = read.success ? thingsFrom(read.output.things) : undefined;
  if (!read.success || things === undefined || !areAllowed(things, random)) return undefined;
  return { things, contents: contentsIn(read.output.contents) };
};

/** Puts what is selected on a clipboard. */
const copyTo = (data: DataTransfer, [event, { scene, selected }]: [ClipboardEvent, EditedSlide]): void => {
  if (scene === undefined || selected.length === 0) return;
  const words = selected.map((id) => wordsOfText(scene.element(id).one, scene.source.contents)).filter((text) => text !== "");
  event.preventDefault();
  data.setData(CLIP_TYPE, textOf(clipOf(scene, selected)));
  data.setData("text/plain", words.join("\n"));
};

const pasteFrom = (data: DataTransfer, [event, edited]: [ClipboardEvent, EditedSlide]): void => {
  const { scene } = edited;
  const clip = clipFrom(data.getData(CLIP_TYPE), edited.random);
  if (scene === undefined || clip === undefined) return;
  event.preventDefault();
  edited.take(pasteStep(scene, { clip, newId: edited.newIds() }), "Pasted");
};

type ClipboardAct = (data: DataTransfer, held: [ClipboardEvent, EditedSlide]) => void;

/** Copies, cuts and pastes elements by the clipboard of the computer, also from one deck to another. An event that a script makes without a clipboard is left to the browser. */
export const followClipboard = ({ stage: { box }, edited }: StageParts): void => {
  const follow = (type: "copy" | "cut" | "paste", act: ClipboardAct): void => {
    box.addEventListener(type, (event) => {
      if (event.clipboardData !== null) act(event.clipboardData, [event, edited]);
    });
  };
  follow("copy", copyTo);
  follow("cut", (data, held) => {
    copyTo(data, held);
    edited.run("delete");
  });
  follow("paste", pasteFrom);
};
