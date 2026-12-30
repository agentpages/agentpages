import type { DeckOp } from "@agentpages/protocol";
import type { ThingOp } from "@agentpages/things";
import { DECK } from "../deck/attributes.js";
import { OUTLINE } from "../deck/outline.js";
import { isStyleName, styleFault } from "../properties/style-fault.js";
import { faultMessage } from "@agentpages/things";
import { inField, refusedFor } from "./refused.js";
import { elementsIn } from "./snapshot.js";
import { type Bench, isOnSlides, mustBeSlide, namedIn, namedWhere, styleNamed, type Targeted } from "./targets.js";
import { setTheme } from "./set-theme.js";
import { setNotes } from "./notes.js";

type Setting = Extract<DeckOp, { op: "set" }>;

type Properties = Record<string, unknown>;

const mustBeStyles = (style: Properties): void => {
  const unknown = Object.entries(style).find(([name]) => !isStyleName(name));
  const fault = unknown && styleFault(...unknown);
  if (fault !== undefined) throw refusedFor(fault.code, faultMessage(fault));
};

const mustBeNoStyles = (attrs: Properties): void => {
  const name = Object.keys(attrs).find(isStyleName);
  if (name !== undefined) throw refusedFor("attribute_unknown", `${name} is a property of CSS. Send it in \`style\`.`);
};

/** What makes the styles that something has those of some names. */
const classesSet = (bench: Bench, { classes, names }: { classes: readonly string[]; names: unknown }): Properties => {
  const { deck } = bench.draft.now;
  if (names !== null && typeof names !== "string") throw refusedFor("attribute_value", `class is ${JSON.stringify(names)}, and takes names of styles with a space between, or null. There are: ${deck.theme.styles.map(({ name }) => name).join(", ")}.`);
  const now = (names ?? "").split(/\s/u).filter((name) => name !== "").map((name) => styleNamed(bench.draft.now, name));
  return Object.fromEntries([...classes.map((id): [string, null] => [`class/${id}`, null]), ...now.map((id): [string, true] => [`class/${id}`, true])]);
};

interface Target {
  /** The slide that is changed. */
  slide: string;
  /** The element on it, or the slide itself. */
  element?: string;
  classes: readonly string[];
}

const targetsOf = ({ draft }: Bench, { kind, ids }: Targeted): Target[] => {
  if (kind !== "elements") return ids.map((id) => ({ slide: id, classes: draft.slide(id).slide.classes }));
  const there = elementsIn(draft.now);
  return ids.flatMap((id) => there.get(id) ?? []).map(({ slide, element }) => ({ slide, element: element.id, classes: element.classes }));
};

const writing = ({ element }: Target, set: Properties): ThingOp => (element === undefined ? { op: "set", root: "slide", set } : { op: "set", root: "elements", id: element, set });

/** Gives slides or elements properties, with one write to each slide. */
const setEach = (bench: Bench, { targets, setOf }: { targets: readonly Target[]; setOf: (target: Target) => Properties }): void => {
  for (const slide of new Set(targets.map((one) => one.slide))) {
    bench.draft.change(slide, { ops: targets.filter((one) => one.slide === slide).map((one) => writing(one, setOf(one))) });
  }
};

/** Sets whether slides are skipped, which is in the outline, and their notes. Returns the rest, which are properties of the slides. */
const slideAttributes = ({ draft }: Bench, { slides, attrs: { skipped, notes, ...own } }: { slides: readonly string[]; attrs: Properties }): Properties => {
  if (skipped !== undefined) draft.share(slides.map((slide) => ({ op: "set", root: OUTLINE, id: slide, set: { skipped } })));
  if (notes !== undefined) setNotes(draft, { slides, notes });
  return own;
};

/** Sets the attributes of slides or of elements. */
const setAttributes = (bench: Bench, { named, attrs }: { named: Targeted; attrs: Properties }): void => {
  mustBeNoStyles(attrs);
  const { class: names, ...rest } = attrs;
  const own = named.kind === "elements" ? rest : slideAttributes(bench, { slides: named.ids, attrs: rest });
  setEach(bench, { targets: targetsOf(bench, named), setOf: ({ classes }) => ({ ...own, ...(names !== undefined && classesSet(bench, { classes, names })) }) });
};

const setDeck = ({ draft }: Bench, attrs: Properties): void => {
  const { cover } = attrs;
  if (typeof cover === "string") inField("cover", () => { mustBeSlide(draft.now, cover); });
  draft.share([{ op: "set", root: DECK, set: attrs }]);
};

const mustBringSomething = ({ style, attrs }: Setting): void => {
  if (Object.keys({ ...style, ...attrs }).length === 0) throw refusedFor("op_form", "It sets nothing. Send style, attrs or both.");
};

const setSection = (bench: Bench, { target, attrs }: { target: { section: string }; attrs: Properties }): void => {
  const { ids } = namedIn(bench, target);
  bench.draft.share(ids.map((id) => ({ op: "set", root: OUTLINE, id, set: attrs })));
};

/** What to set in place of a style of what has none. */
const unstyled = (target: object): string => {
  if ("deck" in target) return "the deck has none. Set a slide, or the kind `slide` of the theme";
  return "section" in target ? "a section has none. Set its slides" : "the theme has none. Send attrs with colors, fonts, kinds, styles or layouts";
};

/** Sets what belongs to no slide: the deck, a section or the theme. */
const setShared = (bench: Bench, { target, style, attrs = {} }: Setting): void => {
  if (style !== undefined) throw refusedFor("op_form", `style: ${unstyled(target)}.`);
  inField("attrs", () => {
    if ("deck" in target) setDeck(bench, attrs);
    else if ("section" in target) setSection(bench, { target, attrs });
    else setTheme(bench, attrs);
  });
};

export const set = (bench: Bench, op: Setting): void => {
  const { target, style, attrs } = op;
  mustBringSomething(op);
  if ("where" in target || isOnSlides(target)) {
    const named = isOnSlides(target) ? namedIn(bench, target) : namedWhere(bench, target);
    if (style !== undefined) inField("style", () => { mustBeStyles(style); setEach(bench, { targets: targetsOf(bench, named), setOf: () => style }); });
    if (attrs !== undefined) inField("attrs", () => { setAttributes(bench, { named, attrs }); });
    return;
  }
  setShared(bench, op);
};
