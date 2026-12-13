/** As many elements of one kind as there is something to show, made once and used again. */
export class ElementPool {
  readonly #parent: HTMLElement;
  readonly #name: string;
  readonly #held: HTMLElement[] = [];

  constructor(parent: HTMLElement, name: string) {
    this.#parent = parent;
    this.#name = name;
  }

  /** Puts an element on each place, and hides those that are left. */
  show<T>(places: readonly T[], put: (element: HTMLElement, place: T) => void): void {
    places.forEach((place, at) => {
      const element = this.#held[at] ?? this.#made();
      element.hidden = false;
      put(element, place);
    });
    for (const spare of this.#held.slice(places.length)) spare.hidden = true;
  }

  #made(): HTMLElement {
    const element = document.createElement("div");
    element.className = this.#name;
    this.#parent.append(element);
    this.#held.push(element);
    return element;
  }
}
