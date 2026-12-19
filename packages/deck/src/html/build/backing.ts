import type { Style, StyleName } from "../../properties/styles.js";
import type { LookEntries, HtmlLook } from "../look/look.js";
import type { BackedPicture, Layer } from "../values/background.js";
import { CORNERS } from "../values/shorthands.js";
import { type ElementDraft, entriesOf, valueOf } from "./draft.js";

const FULL: Style = { position: "absolute", left: "0px", top: "0px", width: "100%", height: "100%" };

const fitOf = ({ fit, at }: BackedPicture): Style => ({ "object-fit": fit, "object-position": at });

/** The corners that cut what is behind an element too. */
const cornersOf = ({ entries }: HtmlLook): Style => {
  const corners: Style = {};
  for (const corner of CORNERS) {
    const value = entries.get(`border-${corner}-radius`)?.value;
    if (value !== undefined) corners[`border-${corner}-radius`] = value;
  }
  return corners;
};

const layerDraft = (layer: Layer, look: HtmlLook): ElementDraft => {
  const own: Style = "picture" in layer ? fitOf(layer.picture) : { background: layer.gradient };
  return {
    kind: "picture" in layer ? "picture" : "group",
    node: undefined,
    entries: entriesOf({ ...FULL, ...cornersOf(look), ...own }),
    themed: "picture" in layer ? "picture" : undefined,
    tagLook: {},
    around: look.environment,
    attributes: "picture" in layer ? { file: layer.picture.source } : {},
    children: [],
    content: undefined,
    isRaised: true,
  };
};

/** What is behind an element when a picture is, as elements of their own: the first is at the back. */
export const behindOf = (look: HtmlLook): ElementDraft[] => look.behind.toReversed().map((layer) => layerDraft(layer, look));

const AXES: readonly [StyleName, StyleName, StyleName][] = [["left", "right", "width"], ["top", "bottom", "height"]];

/** One that is pinned to both edges is as wide as what it is in, which a picture must be told. */
const stretched = (entries: LookEntries): LookEntries => {
  const sized = new Map(entries);
  for (const [start, end, size] of AXES) {
    if (sized.has(size) || sized.get(start)?.value !== "0px" || sized.get(end)?.value !== "0px") continue;
    sized.delete(end);
    sized.set(size, { value: "100%", isOwn: false });
  }
  return sized;
};

/** The look of a picture, when an element is nothing more than the one behind it. */
export const pictureEntries = (look: HtmlLook): { source: string; entries: LookEntries } | undefined => {
  const [layer, ...more] = look.behind;
  const entries = stretched(look.entries);
  if (layer === undefined || more.length > 0 || "gradient" in layer || valueOf(look, "background") !== "transparent") return undefined;
  if (!entries.has("width") || !entries.has("height")) return undefined;
  entries.delete("background");
  for (const [name, entry] of entriesOf(fitOf(layer.picture))) entries.set(name, entry);
  return { source: layer.picture.source, entries };
};
