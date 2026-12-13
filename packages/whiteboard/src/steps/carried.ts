import { jsonFrom, type NewThing } from "@agentpages/board";
import type { Files } from "@agentpages/client";
import type { PictureFile, Pictures } from "@agentpages/parts";
import { fromBase64, isBase64, toBase64 } from "@agentpages/protocol";

/** A file as a clipboard holds it. */
interface CarriedFile {
  id: string;
  name: string;
  mimeType: string;
  blob: string;
}

/** The files of what is on a clipboard, and the view that it was copied in. */
interface Carried {
  from: string;
  files: CarriedFile[];
}

/** Things as they can be pasted, and how many of their files are not on this page. */
interface Brought {
  things: NewThing[];
  lacking: number;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

const isCarriedFile = (value: unknown): value is CarriedFile =>
  isObject(value) && [value.id, value.name, value.mimeType].every((one) => typeof one === "string") && typeof value.blob === "string" && isBase64(value.blob);

const carriedIn = (text: string): Carried => {
  const read = jsonFrom(text);
  const { from, files } = isObject(read) ? read : {};
  return { from: typeof from === "string" ? from : "", files: Array.isArray(files) ? files.filter(isCarriedFile) : [] };
};

const filesOf = (things: readonly NewThing[]): string[] => things.flatMap(({ set = {}, holds = [] }) => [...(typeof set.file === "string" ? [set.file] : []), ...filesOf(holds)]);

const withFiles = (things: readonly NewThing[], names: ReadonlyMap<unknown, string>): NewThing[] =>
  things.map(({ set = {}, holds, ...thing }) => {
    const file = names.get(set.file);
    return { ...thing, set: { ...set, ...(file !== undefined && { file }) }, ...(holds !== undefined && { holds: withFiles(holds, names) }) };
  });

const isSameFile = (one: PictureFile, { blob }: CarriedFile): boolean => toBase64(one.bytes) === blob;

interface CarriedPorts {
  files: Files | undefined;
  pictures: Pictures;
  random: () => number;
}

/** Takes the pictures of elements along from one page to another, where their files have to be too. */
export class CarriedFiles {
  readonly #ports: CarriedPorts;
  readonly #here: string;

  constructor(ports: CarriedPorts) {
    this.#ports = ports;
    this.#here = this.#newId();
  }

  /** The files of some things as the text that a clipboard holds, as far as they are here. */
  clipOf(things: readonly NewThing[]): string {
    const files = [...new Set(filesOf(things))].flatMap((id) => {
      const held = this.#ports.pictures.held(id);
      return held === undefined ? [] : [{ id, name: held.name, mimeType: held.mimeType, blob: toBase64(held.bytes) }];
    });
    return JSON.stringify({ from: this.#here, files } satisfies Carried);
  }

  /** Whether some things can be pasted as they are: they have no files, or were copied in this view. */
  areHere(things: readonly NewThing[], clip: string): boolean {
    return filesOf(things).length === 0 || carriedIn(clip).from === this.#here;
  }

  /** Saves the files of some things on this page. A picture whose file is not to be had has one that is nowhere, and not another of that id. */
  async bring(things: readonly NewThing[], clip: string): Promise<Brought> {
    const { files } = carriedIn(clip);
    const brought = await Promise.all([...new Set(filesOf(things))].map(async (id) => ({ id, name: await this.#save(files.find((file) => file.id === id)) })));
    const names = new Map(brought.map(({ id, name }) => [id, name ?? this.#newId()]));
    return { things: withFiles(things, names), lacking: brought.filter(({ name }) => name === undefined).length };
  }

  /** Gives the id of a file on this page, where it may be already. */
  async #save(file: CarriedFile | undefined): Promise<string | undefined> {
    if (file === undefined) return undefined;
    const { files, pictures } = this.#ports;
    await pictures.address(file.id);
    const held = pictures.held(file.id);
    if (held !== undefined && isSameFile(held, file)) return file.id;
    const id = this.#newId();
    const saved = await files?.put({ id, name: file.name, mimeType: file.mimeType, bytes: fromBase64(file.blob) });
    return saved?.ok === true ? id : undefined;
  }

  #newId(): string {
    return Array.from({ length: 4 }, () => Math.floor(this.#ports.random() * 2 ** 32).toString(36)).join("");
  }
}
