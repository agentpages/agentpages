import type { Theme } from "@agentpages/deck";
import type { Ink, LaidOutDeck, ThemeColor } from "@agentpages/pptx";

type Scheme = LaidOutDeck["theme"];
type Hex = Scheme["colors"]["dk1"];

const CLEAR = "#00000000";
const SERIF = "serif";

/** What the theme has under the name that a value asks for. A name that the theme lost stands for `lost`. */
const named = (value: string, [tokens, lost]: [tokens: Record<string, string>, lost: string]): string =>
  value.replace(/var\(--(.+)\)/u, (_, token: string) => tokens[token] ?? lost);

const digits = (value: string): string =>
  Array.from(value.matchAll(/[\d.]+/gu), ([part], at) => Math.round(Number(part) * (at === 3 ? 255 : 1)).toString(16).padStart(2, "0")).join("");

/** A colour in hex, whose opacity is only there when it is not full. */
const hexOf = (value: string): Hex => {
  const all = value.startsWith("#") ? value.slice(1) : digits(value);
  return `#${all.endsWith("ff") ? all.slice(0, 6) : all}`;
};

/** The first of some families. */
const family = (value: string): string => value.replace(/,.+/u, "").replaceAll(/["']/gu, "").trim();

const headingOf = ({ h1, h2 }: Theme["kinds"]): string | undefined => h1?.["font-family"] ?? h2?.["font-family"];

const fontsOf = ({ fonts, kinds }: Theme): Scheme["fonts"] => {
  const font = (value: string): string => family(named(value, [fonts, SERIF]));
  const body = font(kinds.slide?.["font-family"] ?? fonts.body ?? SERIF);
  return { body, heading: font(headingOf(kinds) ?? fonts.heading ?? body) };
};

const standard: Scheme["colors"] = {
  dk1: "#000000", lt1: "#ffffff", dk2: "#44546a", lt2: "#e7e6e6",
  accent1: "#4472c4", accent2: "#ed7d31", accent3: "#a5a5a5", accent4: "#ffc000", accent5: "#5b9bd5", accent6: "#70ad47",
  hlink: "#0563c1", folHlink: "#954f72",
};

/** In the order in which the colours of a theme take them. */
const SLOTS: readonly ThemeColor[] = ["accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "dk1", "lt1", "dk2", "lt2", "hlink", "folHlink"];

export class Palette {
  readonly scheme: Scheme;
  readonly extra: string[] = [];
  readonly #slots = new Map<string, ThemeColor>();
  readonly #colors: Theme["colors"];

  constructor(theme: Theme) {
    this.#colors = theme.colors;
    const colors = { ...standard };
    const free = new Set(SLOTS);
    const fill = (slot: ThemeColor, value: string | undefined): void => {
      if (value === undefined || !free.delete(slot)) return;
      colors[slot] = hexOf(value);
      this.#slots.set(colors[slot], slot);
    };
    const { ink, paper, accent } = theme.colors;
    SLOTS.forEach((slot) => { fill(slot, theme.colors[slot]); });
    fill("dk1", ink);
    fill("lt1", paper);
    fill("accent1", accent);
    for (const [name, value] of Object.entries(theme.colors)) {
      if (this.#slots.has(hexOf(value))) continue;
      const [slot] = free;
      if (slot === undefined) this.extra.push(`Theme colour ${name} kept as a literal`);
      else fill(slot, value);
    }
    this.scheme = { colors, fonts: fontsOf(theme) };
  }

  ink(value: string): Ink {
    const code = hexOf(value === "transparent" ? CLEAR : named(value, [this.#colors, CLEAR]));
    return this.#slots.get(code) ?? code;
  }

  font(value: string): string {
    const face = family(value);
    const { heading, body } = this.scheme.fonts;
    return face === body ? "+mn-lt" : face === heading ? "+mj-lt" : face;
  }
}
