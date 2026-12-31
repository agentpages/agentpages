import type { Files } from "@agentpages/client";
import type { ElementKind, SlideElement } from "@agentpages/deck";
import { vi } from "vitest";
import { exportOf, label, slide, style } from "./pptx-layout.ts";

/** What a canvas makes of everything that is drawn on it. */
export const DRAWN = "a drawn picture";

/** The address of what is left of a picture that was cut. */
const CUT = "data:image/png,cut";

interface Browser {
  /** What was drawn, in order: the call, what it was given, and the canvas it was for. */
  calls: unknown[][];
  /** The addresses that were made and are still held. */
  held: Set<string>;
}

interface Faults {
  /** What a picture fails with whose address has this in it. */
  broken?: { address: string; error: Error };
  canPaint?: boolean;
  canSave?: boolean;
}

/** Gives jsdom, which decodes and paints nothing, pictures that decode when they have an address, and canvases that say what is painted. */
export const browserWith = ({ broken = { address: "none", error: new Error() }, canPaint = true, canSave = true }: Faults = {}): Browser => {
  const [calls, held]: [unknown[][], Set<string>] = [[], new Set()];
  const decode = function decode(this: HTMLImageElement): Promise<void> {
    const address = String(this.getAttribute("src"));
    if (address === "") return Promise.reject(new DOMException("The source image cannot be decoded.", "EncodingError"));
    return address.includes(broken.address) ? Promise.reject(broken.error) : Promise.resolve();
  };
  const createObjectURL = (blob: Blob): string => {
    const address = `blob:${blob.type}-${String(held.size + 1)}`;
    held.add(address);
    return address;
  };
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: (address: string) => held.delete(address) }));
  Object.assign(HTMLImageElement.prototype, { decode });
  const getContext = function getContext(this: HTMLCanvasElement, kind: string): object | null {
    const size = [this.width, this.height];
    const context = {
      canvas: this,
      fillRect: (...box: number[]) => calls.push(["fillRect", ...box, { ...context, canvas: size }]),
      fillText: (...words: unknown[]) => calls.push(["fillText", ...words, { ...context, canvas: size }]),
      drawImage: (image: HTMLImageElement, ...box: number[]) => calls.push(["drawImage", image.src, ...box]),
    };
    return canPaint && kind === "2d" ? context : null;
  };
  const toBlob = (done: BlobCallback): void => { done(canSave ? new Blob([DRAWN], { type: "image/png" }) : null); };
  Object.assign(HTMLCanvasElement.prototype, { getContext, toBlob, toDataURL: () => CUT });
  return { calls, held };
};

/** Files whose ids are their types, each with its type as its bytes. */
const files: Pick<Files, "get"> = {
  get: (id) => Promise.resolve({ ok: true, value: { bytes: new TextEncoder().encode(id), file: { id, name: id, mimeType: id, size: id.length, updatedAt: "", updatedBy: { kind: "agent", key: "a" } } } }),
};

export const still = (kind: ElementKind, attributes: SlideElement["attributes"] = {}): SlideElement => ({ ...label, kind, attributes, style });

/** The export of one element whose files are there. */
export const exported = async (element: SlideElement, svg = "") => {
  const contents = new Map([[element.id, { svg }]]);
  const { zip, page, losses } = await exportOf({ files, slide: () => ({ slide: { ...slide, elements: [element] }, contents }) });
  const media = await Promise.all(zip.file(/^ppt\/media\//u).map(async (part) => [part.name.split(".").at(-1), await part.async("string")]));
  return { page, media, losses };
};
