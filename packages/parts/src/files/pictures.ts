import type { Files } from "@agentpages/client";
import { toBase64 } from "@agentpages/protocol";
import { type Crop, cut } from "./crop.js";

/** A file that a view has read. */
export interface PictureFile {
  name: string;
  mimeType: string;
  bytes: Uint8Array;
}

/** The files of a page as addresses that an element can show. */
export interface Pictures {
  /** The address of a file, or of what a crop leaves of it, once it is here. Undefined when it cannot be had. */
  address: (file: string, crop?: Crop) => Promise<string | undefined>;
  /** A file that is here already. */
  held: (file: string) => PictureFile | undefined;
}

type Address = Promise<string | undefined>;

type File = Extract<Awaited<ReturnType<Files["get"]>>, { ok: true }>["value"];

/** An address backed by a blob of the file. */
export const blobOf = ({ bytes, file: { mimeType } }: File): string => URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mimeType }));

/** An address that has the file in it, so that it works in a copy of the page too. */
export const dataOf = ({ bytes, file: { mimeType } }: File): string => `data:${mimeType};base64,${toBase64(bytes)}`;

/** Reads each file once. One that cannot be had is asked for again the next time. */
export const createPictures = (files: Pick<Files, "get"> | undefined, addressOf: (file: File, id: string) => string = blobOf): Pictures => {
  const known = new Map<string, Address>();
  const held = new Map<string, PictureFile>();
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
  const hold = (id: string, file: File): string => {
    const { file: { name, mimeType }, bytes } = file;
    held.set(id, { name, mimeType, bytes });
    return addressOf(file, id);
  };
  const whole = (id: string): Address =>
    once(id, async () => {
      const got = await files?.get(id);
      return got?.ok === true ? hold(id, got.value) : undefined;
    });
  const cropped = (id: string, crop: Crop): Address =>
    once(`${id} ${JSON.stringify(crop)}`, async () => {
      const address = await whole(id);
      return address === undefined ? undefined : cut(address, crop);
    });
  return {
    address: (file, crop) => (crop === undefined ? whole(file) : cropped(file, crop)),
    held: (file) => held.get(file),
  };
};
