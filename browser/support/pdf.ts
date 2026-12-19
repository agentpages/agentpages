import { inflateSync } from "node:zlib";

const BYTES = "latin1";

/** Whether an object of a PDF is a picture, whose stream says nothing in words. */
const isPicture = (object: string): boolean => object.startsWith("<</Type /XObject\n/Subtype /Image");

/** The objects of a PDF by their number, each but a picture with its stream in the clear. */
const objectsIn = (pdf: Uint8Array): Map<string, string> => {
  const inflated = (_: string, packed: string): string => inflateSync(Buffer.from(packed, BYTES)).toString(BYTES);
  const objects = Buffer.from(pdf).toString(BYTES).matchAll(/^(\d+) 0 obj\n([\s\S]*?)\nendobj$/gmu);
  return new Map([...objects].map(([, id = "", body = ""]) => [id, isPicture(body) ? body : body.replace(/(?<=\/FlateDecode[\s\S]*)stream\n([\s\S]*)\nendstream$/u, inflated)]));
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

type Objects = ReturnType<typeof objectsIn>;

const wordsDrawn = (objects: Objects, drawing: string): string => {
  const fontOf = (id: string): Font => fontIn(objects.get(/\/ToUnicode (\d+) 0 R/u.exec(objects.get(id) ?? "")?.[1] ?? "") ?? "");
  const drawn = drawing.matchAll(/^\/F(\d+) [\d.]+ Tf$([\s\S]*?)(?=^\/F\d|^ET$)/gmu);
  return Array.from(drawn, ([, id = "", shown = ""]) => {
    const font = fontOf(id);
    return Array.from(shown.matchAll(/<(\w+)> Tj/gu), ([, glyphs = ""]) => read(glyphs, font)).join("");
  })
    .join("")
    .normalize("NFKC");
};

/** The words that Chromium printed into a PDF, in the order it drew them, with ligatures such as ﬁ as their letters. */
export const wordsOf = (pdf: Uint8Array): string => {
  const objects = objectsIn(pdf);
  return wordsDrawn(objects, [...objects.values()].join("\n"));
};

/** One page of a PDF. */
export interface PdfPage {
  /** Its width and height, in points. */
  size: number[];
  words: string;
  /** The sizes of its letters, in px, smallest first. */
  sizes: number[];
  /** Where its links lead: an address, or the number of a page. */
  links: (string | number)[];
  /** How many pictures are drawn on it. */
  pictures: number;
}

const idsIn = (text: string, pattern: RegExp): string[] => (pattern.exec(text)?.[1] ?? "").match(/\d+(?= 0 R)/gu) ?? [];

/** The ids of the pages under a part of the tree of pages, in order. */
const leavesOf = (objects: Objects, id: string): string[] => {
  const part = objects.get(id) ?? "";
  return part.startsWith("<</Type /Pages") ? idsIn(part, /\/Kids \[([^\]]*)\]/u).flatMap((kid) => leavesOf(objects, kid)) : [id];
};

/** What a page is drawn with, and each group that is drawn in it. */
const drawingsOf = (objects: Objects, holder: string): string[] =>
  idsIn(holder, /\/XObject <<(.*?)>>/su).map((id) => objects.get(id) ?? "").flatMap((one) => [one].concat(drawingsOf(objects, one.split("stream")[0] ?? "")));

/** The pages of a PDF that Chromium printed. */
export const pagesOf = (pdf: Uint8Array): PdfPage[] => {
  const objects = objectsIn(pdf);
  const all = [...objects.values()];
  const catalog = all.find((one) => one.startsWith("<</Type /Catalog")) ?? "";
  const [destinations = ""] = idsIn(catalog, /\/Dests (\d+ 0 R)/u).map((id) => objects.get(id));
  const leaves = idsIn(catalog, /\/Pages (\d+ 0 R)/u).flatMap((id) => leavesOf(objects, id));
  const placeOf = (name: string): number => leaves.indexOf(new RegExp(String.raw`/${name} \[(\d+) 0 R`, "u").exec(destinations)?.[1] ?? "") + 1;
  const linkOf = (link: string): string | number => /\/URI \((.*)\)/u.exec(link)?.[1] ?? placeOf(/\/Dest \/([^>\s]+)/u.exec(link)?.[1] ?? "");
  return leaves.map((id) => {
    const page = objects.get(id) ?? "";
    const groups = drawingsOf(objects, page);
    const drawing = [...idsIn(page, /\/Contents (\d+ 0 R)/u).map((one) => objects.get(one)), ...groups.filter((one) => !isPicture(one))].join("\n");
    return {
      size: (/\/MediaBox \[0 0 ([\d. ]+)\]/u.exec(page)?.[1] ?? "").split(" ").map(Number),
      words: wordsDrawn(objects, drawing),
      sizes: [...new Set(Array.from(drawing.matchAll(/^\/F\d+ ([\d.]+) Tf$/gmu), ([, size]) => Number(size)))].toSorted((one, other) => one - other),
      links: idsIn(page, /\/Annots \[([^\]]*)\]/u).map((one) => linkOf(objects.get(one) ?? "")),
      pictures: groups.filter(isPicture).length,
    };
  });
};

/** The JPEG pictures inside a PDF, as bytes. */
export const jpegsOf = (pdf: Uint8Array): Uint8Array[] =>
  [...objectsIn(pdf).values()]
    .filter((one) => isPicture(one) && one.includes("/Filter /DCTDecode"))
    .flatMap((one) => {
      const stream = /stream\n([\s\S]*)\nendstream$/u.exec(one)?.[1];
      return stream === undefined ? [] : [new Uint8Array(Buffer.from(stream, BYTES))];
    });
