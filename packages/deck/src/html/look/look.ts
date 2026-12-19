import type { Style, StyleName } from "../../properties/styles.js";
import type { CssPart } from "../css/nodes.js";
import type { Declaration, SheetRule } from "../css/sheet.js";
import type { Layer } from "../values/background.js";
import type { InheritedName } from "./base.js";
import type { Variables } from "./variables.js";

/** What stands for a property of an element, and where it comes from. */
export interface LookEntry {
  value: string;
  /** The rule that gives it, if one does. */
  rule?: SheetRule;
  /** Whether the element's own `style` gives it. Such a value is kept even if it changes nothing. */
  isOwn: boolean;
  declaration?: Declaration;
}

export type LookEntries = Map<StyleName, LookEntry>;

/** What the elements in an element are read against. */
export interface Environment {
  inherited: Readonly<Record<InheritedName, string>>;
  /** All that the element has, for `inherit`. */
  own: Style;
  variables: Variables;
  /** What stands before an item of a list: `disc`, `decimal`, `none` and the like. */
  mark: string;
}

/** A property of CSS that no slide has, which may still be fine where it stands. */
export interface Stray {
  name: string;
  parts: CssPart[];
  declaration: Declaration;
}

/** Why a value of a property that a slide has cannot be kept. */
export interface Misfit {
  name: string;
  /** Empty when there is nothing to say but what the property may be. */
  message: string;
  code: "style_value" | "token_none" | "css_form" | "limit";
  declaration: Declaration;
}

/** All that the CSS says of one element. */
export interface HtmlLook {
  entries: LookEntries;
  strays: Map<string, Stray>;
  misfits: Misfit[];
  /** As CSS has it: more than a slide keeps. */
  display: string;
  isPositioned: boolean;
  /** What is behind it when a picture is: the first is on top. */
  behind: Layer[];
  /** What HTML says of the look of the tag, its sizes in em. */
  tagLook: Style;
  environment: Environment;
  around: Environment;
}
