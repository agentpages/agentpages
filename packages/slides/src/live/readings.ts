import { LiveReading } from "./reading.js";
import type * as Y from "yjs";

export interface ReadingsPorts<T> {
  read: (yjs: Y.Doc) => T;
  /** Called with what a person changes here in the document with an id. */
  written: (id: string, update: Uint8Array) => void;
}

/** What a view has of the live documents of one collection. */
export class Readings<T extends object> {
  readonly #ports: ReadingsPorts<T>;
  readonly #all = new Map<string, LiveReading<T>>();

  constructor(ports: ReadingsPorts<T>) {
    this.#ports = ports;
  }

  get isRead(): boolean {
    return [...this.#all.values()].every(({ isRead }) => isRead);
  }

  /** The copy of each document, by its id. */
  get copies(): Map<string, Y.Doc> {
    return new Map([...this.#all].map(([id, { yjs }]) => [id, yjs]));
  }

  /** What a document says. Undefined of one that nobody wrote yet. */
  get(id: string): T | undefined {
    return this.#all.get(id)?.says;
  }

  held(id: string): LiveReading<T> | undefined {
    return this.#all.get(id);
  }

  /** The copy of a document, which is empty until it is read. */
  made(id: string): LiveReading<T> {
    const { read, written } = this.#ports;
    const reading = this.#all.get(id) ?? new LiveReading({ read, written: (update) => { written(id, update); } });
    this.#all.set(id, reading);
    return reading;
  }
}
