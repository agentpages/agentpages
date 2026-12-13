import type { Style } from "../../properties/styles.js";
import { STYLE_CLASS, type Theme, type ThemeStyle } from "../../theme/theme.js";
import type { Dressed } from "../build/draft.js";
import { freeName, isNumbered } from "../look/names.js";
import type { Styler } from "../look/styler.js";
import { isSame, sharedLook } from "./common.js";
import { type Group, groupsOf } from "./groups.js";
import { Held } from "./held.js";
import { keptBy } from "./kept.js";
import { SharedRules } from "./rules.js";

interface Sharing {
  theme: Theme;
  /** A deck with slides has a look for each kind already, and no new slide changes it. */
  hasSlides: boolean;
  styler: Styler;
  notices: Set<string>;
  newId: () => string;
}

const OF_SENT = 'The rule for section is only for the slides sent with it. For the whole deck, set it in the theme: {"op":"set","target":{"theme":true},"attrs":{"kinds":{"slide":{…}}}}.';

const isEmpty = (style: Style): boolean => Object.keys(style).length === 0;

/** Turns what elements share into styles of the theme, and says what of its look each must still keep itself. */
export class Shared {
  readonly kinds: Theme["kinds"] = {};
  readonly styles: ThemeStyle[] = [];
  readonly #sharing: Sharing;
  readonly #rules: SharedRules;
  readonly #held: Held;
  readonly #named = new Map<Dressed, Set<string>>();

  constructor(sharing: Sharing, dressed: readonly Dressed[]) {
    this.#sharing = sharing;
    this.#held = new Held(sharing.theme.styles);
    this.#rules = new SharedRules(sharing.styler.rules);
    for (const group of groupsOf(dressed, this.#rules)) this.#share(group);
  }

  /** The ids of the styles that an element has, in the order they apply. */
  classesOf(dressed: Dressed): string[] {
    return this.#held.inOrder(this.#named.get(dressed) ?? []).map(({ id }) => id);
  }

  /** What an element keeps itself, beside its styles. */
  styleOf(dressed: Dressed): Style {
    return keptBy(dressed, this.#givenTo(dressed));
  }

  #givenTo(dressed: Dressed): (Style | undefined)[] {
    const ofKind = dressed.themed && { ...this.#sharing.theme.kinds[dressed.themed], ...this.kinds[dressed.themed] };
    return [ofKind, ...this.#held.inOrder(this.#named.get(dressed) ?? []).map(({ style }) => style)];
  }

  #share(group: Group): void {
    const id = group.kind === undefined ? this.#ofClass(group) : this.#ofKind(group, group.kind);
    if (id === undefined) return;
    for (const member of group.members) this.#named.set(member, (this.#named.get(member) ?? new Set()).add(id));
  }

  #ofKind(group: Group, kind: NonNullable<Group["kind"]>): string | undefined {
    const { theme, hasSlides, notices } = this.#sharing;
    const held = theme.kinds[kind];
    if (held === undefined && !hasSlides && group.members.length > 1) {
      this.#toKind(group, kind);
      return undefined;
    }
    if (!this.#isRedefined(group) || this.#isLookOf(group, held ?? {})) return undefined;
    if (kind === "slide") notices.add(OF_SENT);
    return this.#styleFor(group);
  }

  /** Gives a kind what its first elements share. They need no style for it. */
  #toKind(group: Group, kind: NonNullable<Group["kind"]>): void {
    const look = sharedLook(group, this.#rules);
    if (!isEmpty(look)) this.kinds[kind] = look;
  }

  #ofClass(group: Group): string | undefined {
    const held = this.#sharing.theme.styles.find(({ name }) => name === group.name);
    return held !== undefined && !this.#isRedefined(group) ? held.id : this.#styleFor(group);
  }

  #isRedefined({ key }: Group): boolean {
    return this.#rules.plainFor(key).length > 0;
  }

  /** Whether a style is what the group shares, or what the rules for it alone say. */
  #isLookOf(group: Group, style: Style): boolean {
    const { styler } = this.#sharing;
    const { entries } = styler.lookBy(this.#rules.plainFor(group.key), styler.outermost);
    return isSame(sharedLook(group, this.#rules), style) || isSame(Object.fromEntries([...entries].map(([name, { value }]) => [name, value])), style);
  }

  /** The style of the deck that has the look of a group, or a new one. An element that is alone with a look keeps it itself. */
  #styleFor(group: Group): string | undefined {
    const same = this.#sharing.theme.styles.find(({ name, style }) => isNumbered(name, group.name) && this.#isLookOf(group, style));
    if (same !== undefined) return same.id;
    const style = sharedLook(group, this.#rules);
    if (group.members.length > 1 && !isEmpty(style) && STYLE_CLASS.allows(group.name)) return this.#added(group.name, style);
    this.#noticeHeld(group.name, "Here one element has that class, and it keeps its look itself.");
    return undefined;
  }

  #added(wanted: string, style: Style): string {
    const name = freeName(wanted, (one) => this.#held.named(one) !== undefined);
    this.#noticeHeld(wanted, `The one of this HTML is .${name}.`);
    const added = { id: this.#sharing.newId(), name, style };
    this.styles.push(added);
    this.#held.add(added);
    return added.id;
  }

  #noticeHeld(name: string, instead: string): void {
    const isOfDeck = this.#sharing.theme.styles.some((one) => one.name === name);
    if (isOfDeck) this.#sharing.notices.add(`The deck has another .${name}, which stays as it is. ${instead}`);
  }
}
