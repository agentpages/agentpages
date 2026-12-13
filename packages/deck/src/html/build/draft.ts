import type { ElementKind, SlideAttributes } from "../../elements/elements.js";
import type { ElementAttributes } from "../../properties/attributes.js";
import type { Style, StyleName } from "../../properties/styles.js";
import type { ThemedKind } from "../../theme/theme.js";
import type { ElementContent, TableCell, SlideWords } from "../content.js";
import type { Declaration } from "../css/sheet.js";
import { INHERITED, INITIAL, isInherited, STYLE_NAMES } from "../look/base.js";
import type { LookEntries, Environment } from "../look/look.js";
import type { TagNode } from "../source/nodes.js";

/** Something with a look, before it is known which looks the deck shares. */
export interface Dressed {
  /** What was written, if it was an element of its own. */
  node: TagNode | undefined;
  entries: LookEntries;
  /** The kind whose look of the theme it has. */
  themed: ThemedKind | undefined;
  /** What HTML says of the look of its tag. */
  tagLook: Style;
  /** What it is read against. */
  around: Environment;
}

export interface DraftCell extends Dressed, Omit<TableCell, "classes" | "style"> {}

export type DraftContent = Exclude<ElementContent, { rows: TableCell[][] }> | { rows: DraftCell[][] };

export interface ElementDraft extends Dressed {
  kind: ElementKind;
  attributes: ElementAttributes;
  children: ElementDraft[];
  content: DraftContent | undefined;
  /** Whether CSS paints it over what is only in the flow. */
  isRaised: boolean;
}

export interface DraftSlide extends Dressed {
  node: TagNode;
  attributes: SlideAttributes;
  children: ElementDraft[];
  notes: SlideWords[][];
}

export const valueOf = ({ entries }: Pick<Dressed, "entries">, name: StyleName): string | undefined => entries.get(name)?.value;

/** What a property is where nothing sets it. */
export const naturalOf = (name: StyleName, { inherited }: Environment): string => (isInherited(name) ? inherited[name] : INITIAL[name]);

/** What gives a look a property, if CSS does. */
export const declarationOf = ({ entries }: Pick<Dressed, "entries">, name: StyleName): Declaration | undefined => entries.get(name)?.declaration;

export const isPinned = (dressed: Pick<Dressed, "entries">): boolean => valueOf(dressed, "position") === "absolute";

const OFFSETS = ["left", "top", "right", "bottom"] as const;

const isSet = (dressed: Pick<Dressed, "entries">, name: StyleName): boolean => (valueOf(dressed, name) ?? "auto") !== "auto";

/** Along which of its axes an element says where it is. */
export const pinnedAxes = (dressed: Pick<Dressed, "entries">): { across: boolean; down: boolean } => ({
  across: isSet(dressed, "left") || isSet(dressed, "right"),
  down: isSet(dressed, "top") || isSet(dressed, "bottom"),
});

export const hasOffsets = (dressed: Pick<Dressed, "entries">): boolean => OFFSETS.some((name) => isSet(dressed, name));

/** The values of a look. */
export const styleOf = ({ entries }: Pick<Dressed, "entries">): Style => Object.fromEntries([...entries].map(([name, { value }]) => [name, value]));

/** Entries for values that no rule gives. */
export const entriesOf = (style: Style): LookEntries =>
  new Map(
    STYLE_NAMES.flatMap((name) => {
      const value = style[name];
      return value === undefined ? [] : [[name, { value, isOwn: false }]];
    }),
  );

/** The same, in a place where other things are inherited: what it had from around it is now its own. */
export const rebased = <D extends Dressed>(dressed: D, around: Environment): D => {
  const entries = new Map(dressed.entries);
  for (const name of INHERITED) {
    if (!entries.has(name)) entries.set(name, { value: dressed.around.inherited[name], isOwn: false });
  }
  return { ...dressed, entries, around };
};
