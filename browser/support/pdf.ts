import { inflateSync } from "node:zlib";

const BYTES = "latin1";

/** The objects of a PDF by their number, each with its stream in the clear. */
const objectsIn = (pdf: Uint8Array): Map<string, string> => {
  const inflated = (_: string, packed: string): string => inflateSync(Buffer.from(packed, BYTES)).toString(BYTES);
  const objects = Buffer.from(pdf).toString(BYTES).matchAll(/^(\d+) 0 obj\n([\s\S]*?)\nendobj$/gmu);
  return new Map([...objects].map(([, id = "", body = ""]) => [id, body.replace(/(?<=\/FlateDecode[\s\S]*)stream\n([\s\S]*)\nendstream$/u, inflated)]));
};

const numberIn = (hex: string): number => Number.parseInt(hex, 16);

/** The glyphs of a font, which take one byte or two, and what each says. */
interface Font {
  digits: number;
  letters: Map<number, string>;
}

/** A font from the table that Chromium writes for those who copy words out of the file. */
const fontIn = (table: string): Font => {
  const digits = /begincodespacerange\n<(\w+)>/u.exec(table)?.[1]?.length ?? 4;
  const pairs = [...table.matchAll(/^<(\w+)> <(\w{4})>$/gmu)].map(([, glyph = "", letter = ""]) => [numberIn(glyph), numberIn(letter)] as const);
  const runs = [...table.matchAll(/^<(\w+)> <(\w+)> <(\w{4})>$/gmu)].flatMap(([, from = "", to = "", letter = ""]) =>
    Array.from({ length: numberIn(to) - numberIn(from) + 1 }, (_, at) => [numberIn(from) + at, numberIn(letter) + at] as const));
  return { digits, letters: new Map([...pairs, ...runs].map(([glyph, letter]) => [glyph, String.fromCodePoint(letter)])) };
};

const read = (glyphs: string, { digits, letters }: Font): string =>
  glyphs.replaceAll(new RegExp(String.raw`\w{${String(digits)}}`, "gu"), (glyph) => letters.get(numberIn(glyph)) ?? "\u{FFFD}");

/** The words that Chromium printed into a PDF, in the order it drew them. */
export const wordsOf = (pdf: Uint8Array): string => {
  const objects = objectsIn(pdf);
  const fontOf = (id: string): Font => fontIn(objects.get(/\/ToUnicode (\d+) 0 R/u.exec(objects.get(id) ?? "")?.[1] ?? "") ?? "");
  const drawn = [...objects.values()].join("\n").matchAll(/^\/F(\d+) [\d.]+ Tf$([\s\S]*?)(?=^\/F\d|^ET$)/gmu);
  return Array.from(drawn, ([, id = "", shown = ""]) => {
    const font = fontOf(id);
    return Array.from(shown.matchAll(/<(\w+)> Tj/gu), ([, glyphs = ""]) => read(glyphs, font)).join("");
  }).join("");
};
