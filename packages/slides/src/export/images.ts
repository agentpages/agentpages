import type { Files } from "@agentpages/client";
import type { SlideElement } from "@agentpages/deck";
import type { LaidOutImage, Placement } from "@agentpages/pptx";
import { make } from "../dom/make.js";
import { cropOf } from "../draw/media.js";
import { createPictures, type Original, type Pictures } from "../draw/pictures.js";

type Bitmap = Pick<LaidOutImage, "bytes" | "mediaType" | "crop">;

const unavailable = (error: unknown): undefined => {
  if (!(error instanceof DOMException)) throw error;
};

const raster = async (node: Element, box: Placement["box"]): Promise<Bitmap | undefined> => {
  const canvas = make("canvas");
  canvas.width = Math.round(box.width);
  canvas.height = Math.round(box.height);
  if (canvas.width === 0 || canvas.height === 0) return undefined;
  const context = canvas.getContext("2d");
  if (context === null) return undefined;
  if (node instanceof HTMLDivElement) {
    const css = getComputedStyle(node);
    context.fillStyle = css.backgroundColor;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.font = css.font;
    context.fillStyle = css.color;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(node.textContent, canvas.width / 2, canvas.height / 2, canvas.width);
  } else {
    const image = await decoded(node, canvas);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
  }
  const blob = await new Promise<Blob | null>((resolve) => { canvas.toBlob(resolve); });
  return blob === null ? undefined : { mediaType: "image/png", bytes: new Uint8Array(await blob.arrayBuffer()) };
};

const decoded = async (node: Element, canvas: HTMLCanvasElement): Promise<HTMLImageElement> => {
  if (node instanceof HTMLImageElement) return node;
  const image = new Image();
  if (node instanceof HTMLVideoElement) image.src = node.poster;
  else {
    const svg = node.cloneNode(true);
    if (!(svg instanceof SVGSVGElement)) throw new TypeError("Expected a drawing");
    svg.style.cssText = `width:${String(canvas.width)}px;height:${String(canvas.height)}px`;
    const css = getComputedStyle(node);
    svg.style.color = css.color;
    svg.style.font = css.font;
    const xml = new XMLSerializer().serializeToString(svg);
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  }
  await image.decode();
  return image;
};

const native = (image: Original, one: SlideElement): Bitmap | undefined => {
  const { mimeType, bytes } = image;
  if (mimeType !== "image/jpeg" && mimeType !== "image/png" && mimeType !== "image/gif") return undefined;
  const crop = cropOf(one.attributes);
  return { bytes, mediaType: mimeType, ...(crop && { crop }) };
};

export class StillImages {
  readonly #originals = new Map<string, Original>();
  readonly #pending: Promise<unknown>[] = [];
  readonly pictures: Pictures;

  constructor(files: Pick<Files, "get"> | undefined) {
    const source = createPictures(files, (id, image) => { this.#originals.set(id, image); });
    this.pictures = {
      address: (id, crop) => {
        const ready = source.address(id, crop).catch(unavailable);
        this.#pending.push(ready);
        return ready;
      },
    };
  }

  async ready(root: HTMLElement): Promise<void> {
    await Promise.all(this.#pending);
    this.#pending.length = 0;
    await Promise.all(Array.from(root.querySelectorAll("img[src]"), async (image) => {
      if (image instanceof HTMLImageElement) await image.decode().catch((error: unknown) => {
        unavailable(error);
        image.removeAttribute("src");
      });
    }));
  }

  #original({ kind, attributes }: SlideElement): Original | undefined {
    const id = kind === "video" ? attributes.poster : attributes.file;
    return id === undefined ? undefined : this.#originals.get(id);
  }

  bitmap(one: SlideElement, { node, box }: { node: Element; box: Placement["box"] }): Bitmap | undefined | Promise<Bitmap | undefined> {
    if (node instanceof HTMLImageElement && !node.hasAttribute("src")) return undefined;
    if (one.kind === "picture" || one.kind === "video") {
      const original = this.#original(one);
      if (original === undefined) return undefined;
      return native(original, one) ?? raster(node, box).catch(unavailable);
    }
    return raster(node, box).catch(unavailable);
  }

  release(): void {
    for (const { url } of this.#originals.values()) URL.revokeObjectURL(url);
  }
}
