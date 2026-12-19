import { type Files, reasonOf, saveDownload } from "@agentpages/client";
import { make } from "@agentpages/parts";
import { DECK_EXPORTS, type PagesDownloadParams } from "@agentpages/protocol";

interface Download {
  title: string;
  asked: PagesDownloadParams;
  extension: string;
}

/** The files of a deck that whoever reads it may have (DECK-91 to DECK-96, DECK-108). */
const DOWNLOADS: readonly Download[] = [
  { title: "PDF", asked: { format: "pdf" }, extension: "pdf" },
  { title: "PDF with notes", asked: { format: "pdf", notes: true }, extension: "pdf" },
  { title: "PNG", asked: { format: "png" }, extension: "zip" },
  { title: DECK_EXPORTS.pptx.title, asked: { format: "pptx" }, extension: DECK_EXPORTS.pptx.extension },
];

const NAME = "Slides";

const downloaded = async (files: Files, { asked, extension }: Download): Promise<string> => {
  const got = await files.download(asked);
  return got.ok ? saveDownload(got.value, `${NAME}.${extension}`) : reasonOf(got.fault);
};

/** The buttons that download the deck as a file, which say what the file lacks. */
export const downloadsOf = (files: Files, say: (words: string) => void): HTMLElement => {
  const buttons = DOWNLOADS.map((download) => {
    const button = make("button", { attributes: { type: "button" }, children: [download.title] });
    button.addEventListener("click", () => {
      void downloaded(files, download).then(say);
    });
    return button;
  });
  return make("details", { attributes: { class: "downloads" }, children: [make("summary", { children: ["Download"] }), make("div", { attributes: { role: "group", "aria-label": "Download" }, children: buttons })] });
};
