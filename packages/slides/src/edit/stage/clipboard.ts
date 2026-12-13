import { createSlideDocument, type ElementContent, type NewThing, thingsFrom } from "@agentpages/deck";
import * as v from "valibot";
import * as Y from "yjs";
import { wordsOfText } from "../../draw/title.js";
import { type Contents, storedIn } from "../../words/words.js";
import { ELEMENTS } from "../act/act.js";
import type { Clip } from "../step/copies.js";
import { clipOf, pasteStep } from "../step/paste.js";
import type { EditedSlide } from "./edited-slide.js";
import type { StageParts } from "./under.js";

/** The type under which elements are on the clipboard. */
const CLIP_TYPE = "application/x-agentpages-elements";

const ClipSchema = v.pipe(v.string(), v.parseJson(), v.strictObject({ things: v.unknown(), contents: v.record(v.string(), v.unknown()) }));

const textOf = ({ things, contents }: Clip): string => JSON.stringify({ things, contents: Object.fromEntries(contents) });

/** Whether a slide can have some things: what is on a clipboard may come from anywhere. */
const areAllowed = (things: NewThing[], random: () => number): boolean =>
  createSlideDocument({ maxElements: Infinity }).edit(new Y.Doc(), { ops: [{ op: "insert", root: ELEMENTS, things, at: { side: "end" } }], random }).ok;

/** What elements on a clipboard hold, without what none may. */
const contentsIn = (held: Record<string, unknown>): Contents =>
  new Map(Object.entries(held).flatMap(([id, data]): [string, ElementContent][] => {
    const content = storedIn(data);
    return content === undefined || "notes" in content ? [] : [[id, content]];
  }));

/** Elements from the text of a clipboard. Undefined when it has none. */
const clipFrom = (text: string, random: () => number): Clip | undefined => {
  const read = v.safeParse(ClipSchema, text);
  const things = read.success ? thingsFrom(read.output.things) : undefined;
  if (!read.success || things === undefined || !areAllowed(things, random)) return undefined;
  return { things, contents: contentsIn(read.output.contents) };
};

/** Puts what is selected on a clipboard. Returns whether there was something. */
const copyTo = (event: ClipboardEvent, { scene, selected }: EditedSlide): boolean => {
  if (scene === undefined || selected.length === 0) return false;
  const words = selected.map((id) => wordsOfText(scene.element(id).one, scene.source.contents)).filter((text) => text !== "");
  event.preventDefault();
  event.clipboardData?.setData(CLIP_TYPE, textOf(clipOf(scene, selected)));
  event.clipboardData?.setData("text/plain", words.join("\n"));
  return true;
};

const pasteFrom = (event: ClipboardEvent, edited: EditedSlide): void => {
  const { scene } = edited;
  const clip = clipFrom(event.clipboardData?.getData(CLIP_TYPE) ?? "", edited.random);
  if (scene === undefined || clip === undefined) return;
  event.preventDefault();
  edited.take(pasteStep(scene, { clip, newId: edited.newIds() }), "Pasted");
};

/** Copies, cuts and pastes elements by the clipboard of the computer, also from one deck to another. */
export const followClipboard = ({ stage: { box }, edited }: StageParts): void => {
  box.addEventListener("copy", (event) => {
    copyTo(event, edited);
  });
  box.addEventListener("cut", (event) => {
    if (copyTo(event, edited)) edited.run("delete");
  });
  box.addEventListener("paste", (event) => {
    pasteFrom(event, edited);
  });
};
