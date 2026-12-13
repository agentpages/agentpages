import type { DeckOp } from "@agentpages/protocol";
import type { ThingOp } from "@agentpages/things";
import { DECK } from "../deck/attributes.js";
import { OUTLINE } from "../deck/outline.js";
import { isStyleName, styleFault } from "../properties/style-fault.js";
import { faultMessage } from "@agentpages/things";
import { inField, refusedFor } from "./refused.js";
import { elementsIn } from "./snapshot.js";
import { type Bench, isThings, mustBeSlide, namedIn, namedWhere, styleNamed } from "./targets.js";
import { setTheme } from "./set-theme.js";
import { notesFrom } from "./fills.js";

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
  const now = new Set((names ?? "").split(/\s+/u).filter((name) => name !== "").map((name) => styleNamed(bench.draft.now, name)));
  const dropped = classes.filter((id) => !now.has(id)).map((id): [string, null] => [`class/${id}`, null]);
  return Object.fromEntries([...dropped, ...[...now].map((id): [string, true] => [`class/${id}`, true])]);
};

interface Target {
  /** The slide that is changed. */
  slide: string;
  /** The element on it, or the slide itself. */
  element?: string;
  classes: readonly string[];
}

const targetsOf = ({ draft }: Bench, { kind, ids }: ReturnType<typeof namedIn>): Target[] => {
  if (kind === "slides") return ids.map((id) => ({ slide: id, classes: draft.slide(id).slide.classes }));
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

/** Gives slides notes in place of those they have. */
const setNotes = ({ draft }: Bench, { slides, notes }: { slides: readonly Target[]; notes: unknown }): void => {
  if (notes !== null && typeof notes !== "string") throw refusedFor("attribute_value", `notes is ${JSON.stringify(notes)}, and takes HTML, such as <p>…</p>, or null.`);
  for (const { slide } of slides) draft.change(slide, { words: { ...draft.slide(slide).words, notes: notes === null ? [] : notesFrom(draft, notes) } });
};

/** Sets the attributes of slides and elements. Whether a slide is skipped is in the outline. */
const setAttributes = (bench: Bench, { targets, attrs }: { targets: readonly Target[]; attrs: Properties }): void => {
  mustBeNoStyles(attrs);
  const { class: names, skipped, notes, ...own } = attrs;
  const slides = targets.filter(({ element }) => element === undefined);
  if (skipped !== undefined && slides.length > 0) bench.draft.share(slides.map(({ slide }) => ({ op: "set", root: OUTLINE, id: slide, set: { skipped } })));
  if (notes !== undefined) setNotes(bench, { slides, notes });
  const onElement = { ...(skipped !== undefined && { skipped }), ...(notes !== undefined && { notes }) };
  setEach(bench, {
    targets,
    setOf: ({ element, classes }) => ({ ...own, ...(element !== undefined && onElement), ...(names !== undefined && classesSet(bench, { classes, names })) }),
  });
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
  if ("where" in target || (isThings(target) && !("section" in target))) {
    const targets = targetsOf(bench, isThings(target) ? namedIn(bench, target) : namedWhere(bench, target));
    if (style !== undefined) inField("style", () => { mustBeStyles(style); setEach(bench, { targets, setOf: () => style }); });
    if (attrs !== undefined) inField("attrs", () => { setAttributes(bench, { targets, attrs }); });
    return;
  }
  setShared(bench, op);
};
