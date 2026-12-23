import { FAMILIES, HEX } from "../../properties/values.js";
import { type Theme, TOKEN_NAME } from "../../theme/theme.js";
import { freeName, isNumbered } from "./names.js";

type Names = Record<string, string>;

export type TokenKind = "colors" | "fonts";

const RULES = { colors: HEX, fonts: FAMILIES };

/** The colours and the fonts of the theme, and those that some HTML adds. One that the deck has is never changed. */
export class Tokens {
  readonly added: { colors: Names; fonts: Names } = { colors: {}, fonts: {} };
  readonly notices: string[] = [];
  readonly #theme: Pick<Theme, TokenKind>;

  constructor(theme: Pick<Theme, TokenKind>) {
    this.#theme = theme;
  }

  /** The name that a value has in the theme, or nothing when it cannot be there. */
  nameFor(kind: TokenKind, { name, value }: { name: string; value: string }): string | undefined {
    if (!TOKEN_NAME.allows(name) || !RULES[kind].allows(value)) return undefined;
    const same = Object.entries(this.#all(kind)).find(([known, held]) => held === value && isNumbered(known, name));
    return same?.[0] ?? this.#add(kind, { name, value });
  }

  #all(kind: TokenKind): Names {
    return { ...this.#theme[kind], ...this.added[kind] };
  }

  #add(kind: TokenKind, { name, value }: { name: string; value: string }): string {
    const free = freeName(name, (one) => Object.hasOwn(this.#all("colors"), one) || Object.hasOwn(this.#all("fonts"), one));
    this.added[kind][free] = value;
    if (free !== name) this.notices.push(`The deck has another --${name}, which stays as it is. The one of this HTML is --${free}.`);
    return free;
  }
}
