import type { Style, StyleName } from "../../properties/styles.js";
import { STYLE_CLASS, type Theme, type ThemeStyle } from "../../theme/theme.js";
import type { Dressed } from "../build/draft.js";
import { INITIAL, isInherited, layered, STYLE_NAMES } from "../look/base.js";
import { freeName, isNumbered } from "../look/names.js";
import { baseIn } from "../look/environment.js";
import type { Styler } from "../look/styler.js";
import { type Group, groupsOf } from "./groups.js";

interface Sharing {
  theme: Theme;
  /** A deck with slides has a look for each kind already, and no new slide changes it. */
  hasSlides: boolean;
  styler: Styler;
  notices: Set<string>;
  newId: () => string;
}

const isSame = (one: Style, other: Style): boolean => STYLE_NAMES.every((name) => one[name] === other[name]);

const isEmpty = (style: Style): boolean => Object.keys(style).length === 0;

const mostCommon = (values: readonly string[]): { value: string; count: number } | undefined => {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  const [first] = [...counts].toSorted(([, one], [, other]) => other - one);
  return first && { value: first[0], count: first[1] };
};

/** A property that all of a group have, when what they share gives at least half of them the same value. */
const sharedValue = ({ members, hasRule }: Group, name: StyleName): string | undefined => {
  const entries = members.flatMap((member) => member.entries.get(name) ?? []);
  if (entries.length < members.length) return undefined;
  const given = mostCommon(entries.filter(({ rule }) => rule !== undefined && hasRule(rule)).map(({ value }) => value));
  return given !== undefined && given.count * 2 >= members.length ? given.value : undefined;
};

const sharedLook = (group: Group): Style => {
  const style: Style = {};
  for (const name of STYLE_NAMES) {
    const value = sharedValue(group, name);
    if (value !== undefined) style[name] = value;
  }
  return style;
};

/** Turns what elements share into styles of the theme, and says what of its look each must still keep itself. */
export class Shared {
  readonly kinds: Theme["kinds"] = {};
  readonly styles: ThemeStyle[] = [];
  readonly #sharing: Sharing;
  readonly #named = new Map<Dressed, Set<string>>();

  constructor(sharing: Sharing, dressed: readonly Dressed[]) {
    this.#sharing = sharing;
    for (const group of groupsOf(dressed, sharing.styler.rules)) this.#share(group);
  }

  /** The ids of the styles that an element has, in the order they apply. */
  classesOf(dressed: Dressed): string[] {
    const named = this.#named.get(dressed);
    return named === undefined ? [] : this.#all.filter(({ id }) => named.has(id)).map(({ id }) => id);
  }

  /** What an element keeps itself: all that its styles, its tag and what it is in do not give it, and all that it said itself. */
  styleOf(dressed: Dressed): Style {
    const given = this.#givenTo(dressed);
    const base = baseIn(dressed.tagLook, dressed.around);
    const style: Style = {};
    for (const name of STYLE_NAMES) {
      const entry = dressed.entries.get(name);
      const natural = base[name] ?? (isInherited(name) ? dressed.around.inherited[name] : INITIAL[name]);
      const value = entry?.value ?? natural;
      const isSaid = entry?.isOwn === true && !(name === "position" && value === "relative");
      if (isSaid || value !== (given[name] ?? natural)) style[name] = value;
    }
    return style;
  }

  get #all(): ThemeStyle[] {
    return [...this.#sharing.theme.styles, ...this.styles];
  }

  #givenTo(dressed: Dressed): Style {
    const ids = this.classesOf(dressed);
    const ofKind = dressed.themed && { ...this.#sharing.theme.kinds[dressed.themed], ...this.kinds[dressed.themed] };
    return layered([ofKind, ...this.#all.filter(({ id }) => ids.includes(id)).map(({ style }) => style)]);
  }

  #share(group: Group): void {
    const id = group.kind === undefined ? this.#ofClass(group) : this.#ofKind(group, group.kind);
    if (id === undefined) return;
    for (const member of group.members) this.#named.set(member, (this.#named.get(member) ?? new Set()).add(id));
  }

  #ofKind(group: Group, kind: NonNullable<Group["kind"]>): string | undefined {
    const { theme, hasSlides } = this.#sharing;
    const held = theme.kinds[kind];
    if (held !== undefined || hasSlides) return this.#isRedefined(group) && !this.#isLookOf(group, held ?? {}) ? this.#styleFor(group) : undefined;
    const look = sharedLook(group);
    if (group.members.length > 1 && !isEmpty(look)) this.kinds[kind] = look;
    return undefined;
  }

  #ofClass(group: Group): string | undefined {
    const held = this.#sharing.theme.styles.find(({ name }) => name === group.name);
    return held !== undefined && !this.#isRedefined(group) ? held.id : this.#styleFor(group);
  }

  #isRedefined({ isPlain }: Group): boolean {
    return this.#sharing.styler.rules.some(isPlain);
  }

  /** Whether a style is what the group shares, or what the rules for it alone say. */
  #isLookOf(group: Group, style: Style): boolean {
    const { styler } = this.#sharing;
    const { entries } = styler.lookBy(styler.rules.filter(group.isPlain), styler.outermost);
    return isSame(sharedLook(group), style) || isSame(Object.fromEntries([...entries].map(([name, { value }]) => [name, value])), style);
  }

  /** The style of the deck that has the look of a group, or a new one. An element that is alone with a look keeps it itself. */
  #styleFor(group: Group): string | undefined {
    const { theme, newId, notices } = this.#sharing;
    const same = theme.styles.find(({ name, style }) => isNumbered(name, group.name) && this.#isLookOf(group, style));
    if (same !== undefined) return same.id;
    const style = sharedLook(group);
    const isHeld = theme.styles.some(({ name }) => name === group.name);
    if (group.members.length < 2 || isEmpty(style) || !STYLE_CLASS.allows(group.name)) {
      if (isHeld) notices.add(`The deck has another .${group.name}, which stays as it is. Here one element has that class, and it keeps its look itself.`);
      return undefined;
    }
    const name = freeName(group.name, (one) => this.#all.some((held) => held.name === one));
    if (name !== group.name) notices.add(`The deck has another .${group.name}, which stays as it is. The one of this HTML is .${name}.`);
    const id = newId();
    this.styles.push({ id, name, style });
    return id;
  }
}
