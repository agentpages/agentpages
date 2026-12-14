import { make, makeSvg } from "@agentpages/parts";

const ICONS = {
  out: "M5 10h10",
  in: "M5 10h10M10 5v10",
  whole: "M4 7.5V4h3.5M12.5 4H16v3.5M16 12.5V16h-3.5M7.5 16H4v-3.5",
} as const;

/** The size that a button shows the board at. */
export type Size = keyof typeof ICONS | "actual";

const iconOf = (size: keyof typeof ICONS): SVGElement =>
  makeSvg("svg", { attributes: { viewBox: "0 0 20 20", "aria-hidden": "true" }, children: [makeSvg("path", { attributes: { d: ICONS[size] } })] });

/** The buttons that change how large the board is. */
export class Controls {
  readonly element: HTMLElement;
  readonly #size: HTMLButtonElement;

  constructor(does: (size: Size) => void) {
    const button = (size: Size, { label, shows }: { label: string; shows?: Node }): HTMLButtonElement => {
      const made = make("button", { attributes: { type: "button", class: size, title: label, "aria-label": label }, ...(shows !== undefined && { children: [shows] }) });
      made.addEventListener("click", () => {
        does(size);
      });
      return made;
    };
    this.#size = button("actual", { label: "Show at 100% (Ctrl+0)" });
    this.element = make("div", {
      attributes: { class: "controls", role: "group", "aria-label": "Size" },
      children: [
        button("out", { label: "Zoom out (−)", shows: iconOf("out") }),
        this.#size,
        button("in", { label: "Zoom in (+)", shows: iconOf("in") }),
        button("whole", { label: "Show all (Shift+1)", shows: iconOf("whole") }),
      ],
    });
  }

  show(scale: number): void {
    const size = `${String(Math.round(scale * 100))}%`;
    if (this.#size.textContent !== size) this.#size.textContent = size;
  }
}
