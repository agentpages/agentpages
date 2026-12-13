import type { ThemeStyle } from "../../theme/theme.js";

/** The styles of a deck and those that are added to it, by their ids and their names. */
export class Held {
  readonly #byId = new Map<string, { style: ThemeStyle; order: number }>();
  readonly #byName = new Map<string, ThemeStyle>();

  constructor(styles: readonly ThemeStyle[]) {
    for (const style of styles) this.add(style);
  }

  add(style: ThemeStyle): void {
    this.#byId.set(style.id, { style, order: this.#byId.size });
    if (!this.#byName.has(style.name)) this.#byName.set(style.name, style);
  }

  named(name: string): ThemeStyle | undefined {
    return this.#byName.get(name);
  }

  /** Some styles in the order they apply. */
  inOrder(ids: Iterable<string> | undefined): ThemeStyle[] {
    return [...new Set(ids)]
      .flatMap((id) => this.#byId.get(id) ?? [])
      .toSorted((one, other) => one.order - other.order)
      .map(({ style }) => style);
  }
}
