import { type Random, seeded } from "./random.js";

const pick = <T>(random: Random, from: readonly [T, ...T[]]): T => from[Math.floor(random() * from.length)] ?? from[0];

const whole = (random: Random, most: number): number => Math.floor(random() * (most + 1));

/** What `each` gives, up to `most` times. */
const repeated = (random: Random, { most, each }: { most: number; each: () => string }): string => Array.from({ length: whole(random, most) }, each).join("");

const COLOURS = ["red", "#123", "#12345680", "var(--ink)", "rgb(10 20 30 / 40%)", "hsl(200 50% 40%)"] as const;

const LENGTHS = ["0", "12px", "1.5em", "33.333px", "1rem", "calc(10px + 2em)"] as const;

const SIZES = ["0%", "50%", "120px", "20vw", "auto", "fit-content"] as const;

/** One declaration, with a value at random. */
type Look = (random: Random) => string;

const one = (name: string, values: readonly [string, ...string[]]): Look => (random) => `${name}:${pick(random, values)}`;

const WORD_LOOKS = [
  one("color", COLOURS),
  one("font", ["700 2em/1.2 Georgia, serif", "italic 20px 'Two Words', sans-serif"]),
  one("font-size", ["24px", "2em", "150%"]),
  one("font-weight", ["400", "bold", "600"]),
  one("font-style", ["italic", "normal"]),
  one("line-height", ["1", "1.4", "40px", "normal"]),
  one("letter-spacing", ["0", ".05em", "2px"]),
  one("text-transform", ["uppercase", "none"]),
  one("text-shadow", ["0 2px 4px #0008", "1px 1px var(--ink)", "none"]),
] as const;

const CELL_LOOKS = [
  ...WORD_LOOKS,
  one("padding", ["8px", "1em 20px"]),
  one("border-bottom", ["1px solid red", "none"]),
  one("text-align", ["center", "right", "left"]),
  one("vertical-align", ["middle", "top"]),
] as const;

const LOOKS = [
  ...WORD_LOOKS,
  one("background", [...COLOURS, "linear-gradient(90deg, red 10%, var(--ink))", "radial-gradient(#fff, #0000) 10px 20px / 40px 40px, #abc", "none"]),
  one("padding", [...LENGTHS, "1em 20px", "1px 2px 3px 4px"]),
  one("margin", [...LENGTHS, "0 auto", "-8px 0 0 4px"]),
  one("margin-top", LENGTHS),
  one("width", SIZES),
  one("height", SIZES),
  one("max-width", ["none", "80%", "400px"]),
  one("min-height", ["auto", "140px", "20%"]),
  one("border", ["none", "0", "2px solid red", "1px dashed var(--ink)"]),
  one("border-left", ["8px solid #abc", "none"]),
  one("border-radius", ["0", "50%", "4px 8px", "0% 10px"]),
  one("opacity", ["0", "0.5", "1"]),
  one("text-align", ["center", "right", "left"]),
  one("text-decoration", ["underline", "none"]),
  one("white-space", ["nowrap", "pre", "pre-wrap", "normal"]),
  one("transform", ["rotate(8deg)", "rotate(0deg)", "none"]),
  one("filter", ["blur(4px)", "none"]),
  one("box-shadow", ["0 2px 8px #0008", "none"]),
  one("flex", ["1", "0 0 40%", "1 1 0", "none", "auto"]),
  one("align-self", ["center", "stretch"]),
  one("z-index", ["1", "0", "-1", "auto"]),
] as const;

const LAYOUTS = [
  "display:block",
  "display:flex",
  "display:flex;flex-direction:column;gap:12px",
  "display:flex;gap:8px 1em;align-items:center;justify-content:space-between",
  "display:grid;grid-template-columns:repeat(2, 1fr);gap:0",
  "display:grid;grid-template-columns:1fr 200px;row-gap:4px",
] as const;

const PLACES = ["position:absolute;left:10px;top:20px", "position:absolute;right:0;bottom:5%;width:40%", "position:absolute;inset:0", "position:relative;left:4px"] as const;

const WORDS = ["plain", "two words", " spaced ", "a &lt; b &amp; c", "<br>", "x<br><br>y", "&nbsp;", "“quoted”"] as const;

/** Writes slides at random, of all that a slide may have. */
class Slides {
  readonly #random: Random;

  constructor(random: Random) {
    this.#random = random;
  }

  /** Two slides, and the rules that they share. */
  deck(): string {
    const boxes = ["h1", "p", ".a", ".b", ".c", ".b > p", "div + p"].map((selector) => `${selector}{${this.#look()}}`).join("");
    const rules = `${boxes}td{${this.#look(CELL_LOOKS)}}.a b{${this.#look(WORD_LOOKS)}}.night{background:#102;${this.#look(WORD_LOOKS)}}`;
    return `<style>:root{--ink:#102030}${rules}</style><section style="color:#111">${this.#elements(3)}<aside>Note <b>one</b></aside></section><section class="night">${this.#elements(2)}</section>`;
  }

  #look(looks: readonly [Look, ...Look[]] = LOOKS): string {
    return repeated(this.#random, { most: 4, each: () => `${pick(this.#random, looks)(this.#random)};` });
  }

  #attributes(extra = ""): string {
    const classes = pick(this.#random, ["", "", ' class="a"', ' class="b c"']);
    const style = `${extra}${pick(this.#random, ["", "", `;${pick(this.#random, PLACES)}`])};${this.#look()}`;
    return pick(this.#random, [classes, `${classes} style="${style}"`]);
  }

  #words(): string {
    return `${pick(this.#random, WORDS)}${repeated(this.#random, { most: 4, each: () => this.#marked() })}x`;
  }

  #marked(): string {
    const text = pick(this.#random, WORDS);
    const tag = pick(this.#random, ["b", "i", "u", "s", "code", "sup", "sub"]);
    return pick(this.#random, [text, ` <${tag}>${text}</${tag}> `, `<b>x<i>${text}</i></b>`, `<a href="https://a.example">${text}</a>`, `<span style="color:${pick(this.#random, COLOURS)};font-size:.8em">${text}</span>`]);
  }

  #elements(depth: number): string {
    return repeated(this.#random, { most: 4, each: () => this.#element(depth) });
  }

  #element(depth: number): string {
    const makers = [() => this.#text(), () => this.#text(), () => this.#group(depth), () => this.#group(depth), () => this.#list(), () => this.#table(), () => this.#whole()] as const;
    return pick(this.#random, makers)();
  }

  #text(): string {
    const tag = pick(this.#random, ["p", "h1", "h2", "h3", "div", "pre"]);
    return `<${tag}${this.#attributes()}>${this.#words()}</${tag}>`;
  }

  #group(depth: number): string {
    const tag = pick(this.#random, ["div", 'shape kind="rounded"']);
    const inner = depth === 0 ? this.#text() : this.#elements(depth - 1);
    return `<${tag}${this.#attributes(`position:relative;${pick(this.#random, LAYOUTS)}`)}>${inner}</${tag.split(" ")[0] ?? tag}>`;
  }

  #list(): string {
    const inner = repeated(this.#random, { most: 2, each: () => `<li>${this.#words()}</li>` });
    const nested = pick(this.#random, ["", `<ol><li>${this.#words()}</li></ol>`]);
    return `<ul style="row-gap:${pick(this.#random, LENGTHS)}"><li>${this.#words()}${nested}</li>${inner}</ul>`;
  }

  #table(): string {
    const row = (): string => `<tr><th>${this.#words()}</th><td style="text-align:right;padding:4px">${this.#words()}</td></tr>`;
    return `<table>${row()}${repeated(this.#random, { most: 2, each: row })}</table>`;
  }

  #whole(): string {
    return pick(this.#random, [
      `<img src="file:dusk" alt="Dusk"${this.#attributes()}>`,
      '<line from="10,20" to="300,40" head="end" style="border-top:4px solid red">',
      '<svg viewBox="0 0 10 10" width="40" height="40"><circle cx="5" cy="5" r="4" style="fill:red"/></svg>',
      '<chart>{"mark":"bar","x":"q","y":["v"]}\n\nq,v\na,1</chart>',
    ]);
  }
}

/** The HTML of two slides, the same for the same seed. */
export const randomDeck = (seed: number): string => new Slides(seeded(seed)).deck();
