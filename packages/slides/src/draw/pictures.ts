import type { Files } from "@agentpages/client";
import { toBase64 } from "@agentpages/protocol";
import { type Crop, cut } from "./crop.js";

/** The files of a page as addresses that an element can show. */
export interface Pictures {
  /** The address of a file, or of what a crop leaves of it, once it is here. Undefined when it cannot be had. */
  address: (file: string, crop?: Crop) => Promise<string | undefined>;
}

type Address = Promise<string | undefined>;

type File = Extract<Awaited<ReturnType<Files["get"]>>, { ok: true }>["value"];

const blobOf = ({ bytes, file: { mimeType } }: File): string => URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mimeType }));

/** An address that has the file in it, so that it works in a copy of the page too. */
export const dataOf = ({ bytes, file: { mimeType } }: File): string => `data:${mimeType};base64,${toBase64(bytes)}`;

/** Reads each file once. One that cannot be had is asked for again the next time. */
export const createPictures = (files: Files | undefined, addressOf: (file: File) => string = blobOf): Pictures => {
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
  const whole = (id: string): Address =>
    once(id, async () => {
      const got = await files?.get(id);
      return got?.ok === true ? addressOf(got.value) : undefined;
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
