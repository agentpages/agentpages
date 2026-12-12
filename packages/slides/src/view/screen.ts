import type { Timers } from "@agentpages/protocol";
import { make } from "../dom/make.js";
import type { DeckNow } from "../live/feed.js";
import { kept, moved, type Position, turned } from "../place/moves.js";
import { Bar } from "./bar.js";
import { type Act, actOf } from "./keys.js";
import { nameOf } from "./name.js";
import { Presenting } from "./presenting.js";
import { type ShownDeck, shownDeck } from "./shown.js";
import { Stage, type StagePorts } from "./stage.js";
import { Strip } from "./strip.js";

export interface ScreenPorts extends StagePorts {
  timers: Timers;
}

/** Whether a key presses the button that it is on. */
const isForButton = ({ target, key }: KeyboardEvent): boolean => target instanceof HTMLButtonElement && (key === " " || key === "Enter");

/** A deck that is read: the strip, the stage and the buttons, and where a person is in it. */
export class Screen {
  readonly element: HTMLElement;
  readonly #strip: Strip;
  readonly #stage: Stage;
  readonly #bar: Bar;
  readonly #presenting: Presenting;
  readonly #said = make("p", { attributes: { class: "said", "aria-live": "polite" } });
  #deck: ShownDeck | undefined;
  #position: Position = { isShow: false, at: undefined };

  constructor(ports: ScreenPorts) {
    const does = (act: Act): void => {
      this.#act(act);
    };
    this.#strip = new Strip({
      ...ports,
      pick: (id) => {
        this.#pick(id);
      },
    });
    this.#stage = new Stage(ports);
    this.#stage.onClick(() => {
      if (this.#position.isShow) does("next");
    });
    this.#bar = new Bar(does);
    const main = make("main", { children: [this.#stage.element, this.#bar.element] });
    this.element = make("div", { attributes: { class: "screen", "data-mode": "browse" }, children: [this.#strip.element, main, this.#said] });
    this.#presenting = new Presenting({
      element: this.element,
      timers: ports.timers,
      left: () => {
        does("leave");
      },
    });
    document.addEventListener("keydown", this.#pressed);
  }

  show(now: DeckNow): void {
    const isFirst = this.#deck === undefined;
    this.#deck = shownDeck(now, this.#deck);
    const { canvas, slides } = this.#deck;
    this.element.style.setProperty("--slide-width", String(canvas.width));
    this.element.style.setProperty("--slide-height", String(canvas.height));
    this.#position = kept(slides, this.#position);
    const { at } = this.#position;
    this.#strip.show(this.#deck, at === "end" ? undefined : at);
    this.#draw(this.#deck);
    if (isFirst) this.#stage.focus();
  }

  close(): void {
    document.removeEventListener("keydown", this.#pressed);
    this.#presenting.close();
  }

  readonly #pressed = (event: KeyboardEvent): void => {
    const act = actOf(event, this.#position.isShow);
    if (act === undefined || isForButton(event)) return;
    event.preventDefault();
    this.#act(act);
  };

  #act(act: Act): void {
    if (this.#deck === undefined) return;
    const { slides } = this.#deck;
    const position = this.#position;
    if (act === "present" || act === "leave") this.#go(turned(slides, { ...position, isShow: act === "present" }));
    else this.#go(moved(slides, { position, move: act }));
  }

  #pick(id: string): void {
    const at = this.#deck?.slides.find((one) => one.id === id);
    if (at !== undefined) this.#go({ isShow: false, at });
  }

  #go(position: Position): void {
    if (this.#deck === undefined) return;
    const isStart = position.isShow && !this.#position.isShow;
    this.#position = position;
    if (position.at !== "end") this.#strip.mark(position.at);
    this.#draw(this.#deck);
    if (isStart) this.#stage.focus();
    if (position.at !== undefined) this.#said.textContent = position.at === "end" ? "End of the show" : nameOf(this.#deck, position.at);
  }

  #draw(deck: ShownDeck): void {
    const { isShow, at } = this.#position;
    this.#presenting.set(isShow);
    this.#strip.element.inert = isShow;
    this.#stage.show(deck, at);
    this.#bar.show({ slides: deck.slides, at, isShow });
  }
}
