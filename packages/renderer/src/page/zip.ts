import JSZip from "jszip";

/** The same pictures make the same ZIP. */
const MADE = new Date("1980-01-01T00:00:00Z");

/** A ZIP of PNGs, named `001.png` and on. All of it is base64. A PNG is compressed already, so it goes in as it is. */
export const zipOf = (pngs: readonly string[]): Promise<string> => {
  const zip = new JSZip();
  pngs.forEach((png, at) => {
    zip.file(`${String(at + 1).padStart(3, "0")}.png`, png, { base64: true, date: MADE });
  });
  return zip.generateAsync({ type: "base64", compression: "STORE" });
};
