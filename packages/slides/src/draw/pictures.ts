import type { Files } from "@agentpages/client";
import { type Crop, cut } from "./crop.js";

/** The files of a page as addresses that an element can show. */
export interface Pictures {
  /** The address of a file, or of what a crop leaves of it, once it is here. Undefined when it cannot be had. */
  address: (file: string, crop?: Crop) => Promise<string | undefined>;
}

export interface Original {
  url: string;
  bytes: Uint8Array;
  mimeType: string;
}

type Address = Promise<string | undefined>;

/** Reads each file once. One that cannot be had is asked for again the next time. */
export const createPictures = (files: Pick<Files, "get"> | undefined, loaded?: (id: string, image: Original) => void): Pictures => {
  const known = new Map<string, Address>();
  const read = async (key: string, reading: () => Address): Address => {
    const address = await reading();
    if (address === undefined) known.delete(key);
    return address;
  };
  const once = (key: string, reading: () => Address): Address => {
    const one = known.get(key) ?? read(key, reading);
    known.set(key, one);
    return one;
  };
  const remember = (id: string, { bytes, file: { mimeType } }: { bytes: Uint8Array; file: { mimeType: string } }): string => {
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mimeType }));
    loaded?.(id, { url, bytes, mimeType });
    return url;
  };
  const whole = (id: string): Address =>
    once(id, async () => {
      const got = await files?.get(id);
      return got?.ok === true ? remember(id, got.value) : undefined;
    });
  const cropped = (id: string, crop: Crop): Address =>
    once(`${id} ${JSON.stringify(crop)}`, async () => {
      const address = await whole(id);
      return address === undefined ? undefined : cut(address, crop);
    });
  return {
    address: (file, crop) => (crop === undefined ? whole(file) : cropped(file, crop)),
  };
};
