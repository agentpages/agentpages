import type { Files } from "@agentpages/client";
import { type Crop, cut } from "./crop.js";

/** The files of a page as addresses that an element can show. */
export interface Pictures {
  /** The address of a file, or of what a crop leaves of it, once it is here. Undefined when it cannot be had. */
  address: (file: string, crop?: Crop) => Promise<string | undefined>;
  close: () => void;
}

type Address = Promise<string | undefined>;

/** Reads each file once. One that cannot be had is asked for again the next time. */
export const createPictures = (files: Files | undefined): Pictures => {
  const known = new Map<string, Address>();
  const made: string[] = [];
  const addressOf = (blob: Blob): string => {
    const address = URL.createObjectURL(blob);
    made.push(address);
    return address;
  };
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
  const whole = (id: string): Address =>
    once(id, async () => {
      const got = await files?.get(id);
      return got?.ok === true ? addressOf(new Blob([new Uint8Array(got.value.bytes)], { type: got.value.file.mimeType })) : undefined;
    });
  const cropped = (id: string, crop: Crop): Address =>
    once(`${id} ${JSON.stringify(crop)}`, async () => {
      const address = await whole(id);
      return address === undefined ? undefined : addressOf(await cut(address, crop));
    });
  return {
    address: (file, crop) => (crop === undefined ? whole(file) : cropped(file, crop)),
    close: () => {
      for (const address of made) URL.revokeObjectURL(address);
      known.clear();
    },
  };
};
