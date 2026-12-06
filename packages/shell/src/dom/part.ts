/** A part of the screen. */
export interface Part<Shown> {
  element: HTMLElement;
  /** Makes the element look as this says. */
  show: (shown: Shown) => void;
}
