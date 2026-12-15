import JSZip from "jszip";

const PROPERTIES = "docProps/core.xml";

/** The parts that name links, each before the list of its links. */
const LINKED = ["word/document.xml", "word/_rels/document.xml.rels", "word/footnotes.xml", "word/_rels/footnotes.xml.rels"];

const TIME = /(?<=<dcterms:\w+ [^>]*>)[^<]*/gu;

/** The name that `docx` draws for a link. */
const LINK = /(?<=<w:hyperlink [^>]*r:id="|<Relationship Id=")rId[\w-]{21}(?=")/gu;

/** Names each link by its number in the file. */
const numbered = (): ((xml: string) => string) => {
  const names = new Map<string, string>();
  const nameOf = (drawn: string): string => {
    const name = names.get(drawn) ?? `link${String(names.size + 1)}`;
    names.set(drawn, name);
    return name;
  };
  return (xml) => xml.replaceAll(LINK, nameOf);
};

/** Changes parts of a file, one after another. */
const change = async (zip: JSZip, { paths, by }: { paths: string[]; by: (xml: string) => string }): Promise<void> => {
  const entries = await Promise.all(
    paths
      .flatMap((path) => Object.values(zip.files).filter((file) => file.name === path))
      .map(async (file): Promise<[string, string]> => [file.name, await file.async("string")]),
  );
  for (const [name, text] of entries) zip.file(name, by(text));
};

/** A Word file with one time throughout, and without the names that `docx` draws by chance: one document is always the same bytes. */
export const settled = async (blob: ArrayBuffer, at: string): Promise<Uint8Array> => {
  const zip = await JSZip.loadAsync(blob);
  await change(zip, { paths: [PROPERTIES], by: (xml) => xml.replaceAll(TIME, at) });
  await change(zip, { paths: LINKED, by: numbered() });
  const date = new Date(at);
  for (const file of Object.values(zip.files)) file.date = date;
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
};
