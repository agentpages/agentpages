import type { ThemeStyle } from "../../theme/theme.js";

/** The styles of a deck and those that are added to it, in the order they apply. */
export class Held {
  readonly #styles: ThemeStyle[];

  constructor(styles: readonly ThemeStyle[]) {
    this.#styles = [...styles];
  }

  add(style: ThemeStyle): void {
    this.#styles.push(style);
  }

  hasNamed(wanted: string): boolean {
    return this.#styles.some(({ name }) => name === wanted);
  }

  /** Some styles in the order they apply. */
  inOrder(ids: Iterable<string> | undefined): ThemeStyle[] {
    const wanted = new Set(ids);
    return this.#styles.filter(({ id }) => wanted.has(id));
  }
}
