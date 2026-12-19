import { vi } from "vitest";

/** What was made into an address, by that address. */
export const addressed = new Map<string, Blob>();

/** What was cut out of a picture: the place and size of the cut, and the size of what it became. */
export const cuts: number[][] = [];

/** What was filled on a canvas: the colour, and the rectangle that was filled. */
export const fills: [string, ...number[]][] = [];

/** Gives jsdom, which shows no pictures, addresses of files and pictures of 400 by 200 that can be cut. */
export const showPictures = ({ canDraw = true } = {}): void => {
  addressed.clear();
  cuts.length = 0;
  fills.length = 0;
  const createObjectURL = (blob: Blob): string => {
    const address = `blob:${String(addressed.size + 1)}`;
    addressed.set(address, blob);
    return address;
  };
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL }));
  Object.assign(HTMLImageElement.prototype, { decode: () => Promise.resolve() });
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(400);
  vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockReturnValue(200);
  Object.assign(HTMLCanvasElement.prototype, {
    getContext: (kind: string) => {
      if (!canDraw) return null;
      const context = {
        fillStyle: "",
        fillRect: (...place: number[]) => { fills.push([context.fillStyle, ...place]); },
        drawImage: (_picture: unknown, ...place: number[]) => { cuts.push([...place, kind.length]); },
      };
      return context;
    },
    toDataURL: () => `data:cut ${String(cuts.length)}`,
  });
};
