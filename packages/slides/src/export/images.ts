import type { Files } from "@agentpages/client";
import type { SlideElement } from "@agentpages/deck";
import { blobOf, createPictures, make, type Pictures } from "@agentpages/parts";
import type { LaidOutImage, Placement } from "@agentpages/pptx";
import { cropOf } from "../draw/media.js";

interface Original {
  url: string;
  bytes: Uint8Array;
  mimeType: string;
}

type Bitmap = Pick<LaidOutImage, "bytes" | "mediaType" | "crop">;

interface Drawn {
  node: Element;
  box: Placement["box"];
}

/** A picture that the browser cannot decode is left out. Anything else that goes wrong is a fault. */
const unavailable = (error: unknown): undefined => {
  if (!(error instanceof DOMException) || error.name !== "EncodingError") throw error;
};

/** The box of an element with its words in the middle. */
const paintWords = (context: CanvasRenderingContext2D, node: HTMLDivElement): void => {
  const { canvas: { width, height } } = context;
  const { backgroundColor, color, font } = getComputedStyle(node);
  Object.assign(context, { font, fillStyle: backgroundColor, textAlign: "center", textBaseline: "middle" });
  context.fillRect(0, 0, width, height);
  context.fillStyle = color;
  context.fillText(node.textContent, width / 2, height / 2, width);
};

/** A drawing as a file of its own, with what it takes from around it. */
const drawingAddress = (node: Element, { width, height }: HTMLCanvasElement): string => {
  const { color, font } = getComputedStyle(node);
  const svg = document.importNode(node, true);
  svg.setAttribute("style", `width:${String(width)}px;height:${String(height)}px;color:${color};font:${font}`);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
};

const decoded = async (node: Element, canvas: HTMLCanvasElement): Promise<HTMLImageElement> => {
  if (node instanceof HTMLImageElement) return node;
  const image = make("img");
  image.src = node instanceof HTMLVideoElement ? node.poster : drawingAddress(node, canvas);
  await image.decode();
  return image;
};

const raster = async ({ node, box }: Drawn): Promise<Bitmap | undefined> => {
  const canvas = Object.assign(make("canvas"), { width: Math.round(box.width), height: Math.round(box.height) });
  const context = canvas.getContext("2d");
  if (context === null) return undefined;
  if (node instanceof HTMLDivElement) paintWords(context, node);
  else context.drawImage(await decoded(node, canvas), 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => { canvas.toBlob(resolve); });
  return blob === null ? undefined : { mediaType: "image/png", bytes: new Uint8Array(await blob.arrayBuffer()) };
};

const NATIVE = ["image/jpeg", "image/png", "image/gif"] as const;

/** A picture as it is, when PowerPoint can show it. */
const native = ({ mimeType, bytes }: Original, { attributes }: SlideElement): Bitmap | undefined => {
  const mediaType = NATIVE.find((type) => type === mimeType);
  const crop = cropOf(attributes);
  return mediaType && { bytes, mediaType, ...(crop && { crop }) };
};

const decode = (node: HTMLImageElement | HTMLVideoElement): Promise<void> => {
  const image = node instanceof HTMLImageElement ? node : Object.assign(make("img"), { src: node.poster });
  return image.decode().catch((error: unknown) => {
    unavailable(error);
    node.removeAttribute(node instanceof HTMLImageElement ? "src" : "poster");
  });
};

const missing = (node: Element): boolean =>
  (node instanceof HTMLImageElement && !node.hasAttribute("src")) || (node instanceof HTMLVideoElement && !node.hasAttribute("poster"));

export class StillImages {
  readonly #originals = new Map<string | undefined, Original>();
  readonly #asked = new Set<Promise<unknown>>();
  readonly pictures: Pictures;

  constructor(files: Pick<Files, "get"> | undefined) {
    const source = createPictures(files, (got, id) => {
      const url = blobOf(got);
      this.#originals.set(id, { url, bytes: got.bytes, mimeType: got.file.mimeType });
      return url;
    });
    this.pictures = {
      address: (id, crop) => {
        const address = source.address(id, crop).catch(unavailable);
        this.#asked.add(address);
        return address.catch((): undefined => {});
      },
      held: (file) => source.held(file),
    };
  }

  /** Resolves once every picture of a slide is shown, or cannot be. */
  async ready(root: HTMLElement): Promise<void> {
    await Promise.all(this.#asked);
    await Promise.all(Array.from(root.querySelectorAll<HTMLImageElement | HTMLVideoElement>("img[src], video[poster]"), decode));
  }

  bitmap(one: SlideElement, drawn: Drawn): Bitmap | undefined | Promise<Bitmap | undefined> {
    if (missing(drawn.node)) return undefined;
    const { file, poster } = one.attributes;
    const original = this.#originals.get(one.kind === "video" ? poster : file);
    return (original && native(original, one)) ?? raster(drawn).catch(unavailable);
  }

  release(): void {
    for (const { url } of this.#originals.values()) URL.revokeObjectURL(url);
  }
}
