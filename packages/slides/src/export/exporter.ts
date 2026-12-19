import type { Files } from "@agentpages/client";
import type { PptxNotice } from "@agentpages/pptx";
import { toBase64, type ViewExportParams, type ViewExportResult } from "@agentpages/protocol";
import { lossOf } from "../print/losses.js";
import type { Holder, StillSlide } from "../still/held.js";
import { pptxOf } from "./deck.js";

/** The most losses that a view says of one file. */
const MOST_LOSSES = 20;

const lossesOf = (notices: readonly PptxNotice[], slides: readonly StillSlide[]): string[] => {
  const kinds = [...new Set(notices.map(({ loss }) => loss))];
  const all = kinds.flatMap((loss) => lossOf(loss, slides.filter(({ id }) => notices.some((notice) => notice.loss === loss && notice.slide === id))));
  return all.length > MOST_LOSSES ? [...all.slice(0, MOST_LOSSES - 1), `And ${String(all.length - MOST_LOSSES + 1)} other kinds of loss.`] : all;
};

/** Makes the files of a deck that its view makes, as one commit left it: a PowerPoint file of all its slides, or of one. */
export class Exporter {
  readonly #holder: Holder;
  readonly #files: Files | undefined;

  constructor({ holder, files }: { holder: Holder; files: Files | undefined }) {
    this.#holder = holder;
    this.#files = files;
  }

  /** Waits until there is a deck. */
  async export({ format, part }: ViewExportParams): Promise<ViewExportResult> {
    if (format !== "pptx") throw new Error(`A deck is not made into ${format}.`);
    const deck = await this.#holder.deck;
    const slides = deck.slides.filter(({ id }) => part === undefined || id === part);
    if (slides.length === 0) throw new Error(`The deck has no slide ${String(part)}.`);
    const { bytes, notices } = await pptxOf({ ...deck, slides, slide: (one) => one, ...(this.#files && { files: this.#files }) });
    return { blob: toBase64(bytes), losses: lossesOf(notices, slides) };
  }
}
