import type { Style, StyleName } from "../../properties/styles.js";
import type { LookEntries, HtmlLook } from "../look/look.js";
import type { BackedPicture, Layer } from "../values/background.js";
import { CORNERS } from "../values/shorthands.js";
import { type ElementDraft, entriesOf, styleOf, valueOf } from "./draft.js";
import { bareDraft } from "./parts.js";

const FULL: Style = { position: "absolute", left: "0px", top: "0px", width: "100%", height: "100%" };

const fitOf = ({ fit, at }: BackedPicture): Style => ({ "object-fit": fit, "object-position": at });

const CORNER_LOOK: ReadonlySet<string> = new Set(CORNERS.map((corner) => `border-${corner}-radius`));

/** The corners that cut what is behind an element too. */
const cornersOf = (look: HtmlLook): Style => Object.fromEntries(Object.entries(styleOf(look)).filter(([name]) => CORNER_LOOK.has(name)));

/** What shows a layer: a picture, or a box with a gradient. */
const shownAs = (layer: Layer): Pick<ElementDraft, "kind" | "themed" | "attributes"> & { own: Style } =>
  "picture" in layer
    ? { kind: "picture", themed: "picture", attributes: { file: layer.picture.source }, own: fitOf(layer.picture) }
    : { kind: "group", themed: undefined, attributes: {}, own: { background: layer.gradient } };

const layerDraft = (layer: Layer, look: HtmlLook): ElementDraft => {
  const { own, ...shown } = shownAs(layer);
  return { ...bareDraft(look.environment), ...shown, entries: entriesOf({ ...FULL, ...cornersOf(look), ...own }) };
};

/** What is behind an element when a picture is, as elements of their own: the first is at the back. */
export const behindOf = (look: HtmlLook): ElementDraft[] => look.behind.toReversed().map((layer) => layerDraft(layer, look));

const AXES: readonly [StyleName, StyleName, StyleName][] = [["left", "right", "width"], ["top", "bottom", "height"]];

/** One that is pinned to both edges is as wide as what it is in, which a picture must be told. */
const stretched = (look: HtmlLook): LookEntries => {
  const axes = AXES.filter(([start, end, size]) => valueOf(look, start) === "0px" && valueOf(look, end) === "0px" && !look.entries.has(size));
  const ends = new Set(axes.map(([, end]) => end));
  const sizes = entriesOf(Object.fromEntries(axes.map(([, , size]) => [size, "100%"])));
  return new Map([...[...look.entries].filter(([name]) => !ends.has(name)), ...sizes]);
};

/** The look of a picture, when an element is nothing more than the one behind it. */
export const pictureEntries = (look: HtmlLook): { source: string; entries: LookEntries } | undefined => {
  const layer = look.behind.find((one) => "picture" in one);
  const entries = stretched(look);
  if (layer === undefined || look.behind.length > 1 || valueOf(look, "background") !== "transparent") return undefined;
  if (!entries.has("width") || !entries.has("height")) return undefined;
  entries.delete("background");
  for (const [name, entry] of entriesOf(fitOf(layer.picture))) entries.set(name, entry);
  return { source: layer.picture.source, entries };
};
