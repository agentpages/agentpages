import type { Theme } from "@agentpages/deck";
import type { Ink, LaidOutDeck, ThemeColor } from "@agentpages/pptx";

type Scheme = LaidOutDeck["theme"];
type Hex = Scheme["colors"]["dk1"];

const hex = (value: string): value is Hex => value.startsWith("#");

const byte = (v: number): string => Math.round(v).toString(16).padStart(2, "0");

const rgb = (value: string): Hex => {
  const lower = value.toLowerCase().replace(/^(#[\da-f]{6})ff$/u, "$1");
  if (hex(lower)) return lower;
  const [r, g, b, a = 1] = Array.from(value.matchAll(/[\d.]+/gu), ([part]) => Number(part));
  if (r === undefined || g === undefined || b === undefined) throw new TypeError(`Unknown colour ${value}`);
  return `#${byte(r)}${byte(g)}${byte(b)}${a === 1 ? "" : byte(255 * a)}`;
};

const family = (value: string): string => value.split(",", 1).join("").trim().replaceAll(/["']/gu, "");

const headingOf = (theme: Theme["kinds"]): string | undefined => theme.h1?.["font-family"] ?? theme.h2?.["font-family"];

const fontsOf = ({ fonts, kinds }: Theme): Scheme["fonts"] => {
  const font = (value: string): string => family(value.replace(/var\(--(.+)\)/u, (_, token: string) => String(fonts[token])));
  const body = font(kinds.slide?.["font-family"] ?? fonts.body ?? "serif");
  const heading = font(headingOf(kinds) ?? fonts.heading ?? body);
  return { body, heading };
};

const standard: Scheme["colors"] = {
  dk1: "#000000", lt1: "#ffffff", dk2: "#44546a", lt2: "#e7e6e6",
  accent1: "#4472c4", accent2: "#ed7d31", accent3: "#a5a5a5", accent4: "#ffc000", accent5: "#5b9bd5", accent6: "#70ad47",
  hlink: "#0563c1", folHlink: "#954f72",
};

const slot = (key: string): key is ThemeColor => Object.hasOwn(standard, key);
const preferred: Record<string, ThemeColor> = { ink: "dk1", paper: "lt1", accent: "accent1" };

export class Palette {
  readonly scheme: Scheme;
  readonly extra: string[] = [];
  readonly #slots = new Map<string, ThemeColor>();
  readonly #source: Theme;

  constructor(theme: Theme) {
    this.#source = theme;
    const colors = { ...standard };
    const available = new Set(Object.keys(standard).filter(slot).toSorted((a, b) => Number(b.startsWith("accent")) - Number(a.startsWith("accent"))));
    const tokens = Object.entries(theme.colors);
    const assign = (key: ThemeColor, value: string): void => {
      colors[key] = rgb(value);
      this.#slots.set(colors[key], key);
      available.delete(key);
    };
    tokens.forEach(([name, value]) => { if (slot(name)) assign(name, value); });
    for (const [name, value] of tokens) {
      const key = preferred[name];
      if (key !== undefined && available.has(key)) assign(key, value);
    }
    for (const [name, value] of tokens) {
      if (this.#slots.has(rgb(value))) continue;
      const key = available.values().next().value;
      if (key === undefined) this.extra.push(`Theme colour ${name} kept as a literal`);
      else assign(key, value);
    }
    this.scheme = { colors, fonts: fontsOf(theme) };
  }

  ink(value: string): Ink {
    const code = value === "transparent" ? "#00000000" : rgb(value.replace(/var\(--(.+)\)/u, (_, key: string) => String(this.#source.colors[key])));
    return this.#slots.get(code) ?? code;
  }

  font(value: string): string {
    const face = family(value);
    const { heading, body } = this.scheme.fonts;
    return face === body ? "+mn-lt" : face === heading ? "+mj-lt" : face;
  }
}
