import { make, makeSvg } from "@agentpages/parts";
import type { PlacedSlide } from "../place/order.js";
import type { Where } from "../place/moves.js";
import type { Act } from "./keys.js";

const ICONS = {
  back: "M12.5 4.5 7 10l5.5 5.5",
  next: "M7.5 4.5 13 10l-5.5 5.5",
  present: "M6 4v12l10-6z",
  leave: "M5 5l10 10M15 5 5 15",
} as const;

type Icon = keyof typeof ICONS;

const buttonOf = (act: Icon, { label, words, does }: { label: string; words?: string; does: (act: Act) => void }): HTMLButtonElement => {
  const icon = makeSvg("svg", { attributes: { viewBox: "0 0 20 20", "aria-hidden": "true" }, children: [makeSvg("path", { attributes: { d: ICONS[act] } })] });
  const button = make("button", { attributes: { type: "button", class: act, title: label, "aria-label": label }, children: [icon, ...(words === undefined ? [] : [words])] });
  button.addEventListener("click", () => {
    does(act);
  });
  return button;
};

/** The buttons under the stage, which are over it in a show. */
export class Bar {
  readonly element: HTMLElement;
  readonly #count = make("span", { attributes: { class: "count", "aria-hidden": "true" } });
  readonly #back: HTMLButtonElement;
  readonly #next: HTMLButtonElement;
  readonly #present: HTMLButtonElement;

  constructor(does: (act: Act) => void) {
    this.#back = buttonOf("back", { label: "Previous slide", does });
    this.#next = buttonOf("next", { label: "Next slide", does });
    this.#present = buttonOf("present", { label: "Present (F)", words: "Present", does });
    const leave = buttonOf("leave", { label: "Leave the show (Esc)", does });
    this.element = make("div", { attributes: { class: "bar", role: "group", "aria-label": "Show" }, children: [this.#back, this.#count, this.#next, this.#present, leave] });
  }

  show({ slides, at, isShow }: { slides: readonly PlacedSlide[]; at: Where | undefined; isShow: boolean }): void {
    const number = at === "end" ? slides.length : (at?.number ?? 0);
    this.#count.textContent = `${String(number)} / ${String(slides.length)}`;
    this.#back.disabled = number <= 1 && at !== "end";
    this.#next.disabled = !isShow && number === slides.length;
    this.#present.disabled = slides.length === 0;
  }
}
