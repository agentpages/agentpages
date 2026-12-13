import { make } from "@agentpages/parts";
import type { DeckNow } from "../live/feed.js";
import { kept, moved, type ShowPosition, turned, type Where } from "../place/moves.js";
import { Bar } from "./bar.js";
import { type Act, actOf } from "./keys.js";
import { nameOf } from "./name.js";
import { Presenting, type PresentingPorts } from "./presenting.js";
import { type ShownDeck, shownDeck } from "./shown.js";
import { Stage, type StagePorts } from "./stage.js";
import { Strip } from "./strip.js";

export type ScreenPorts = StagePorts & Pick<PresentingPorts, "timers">;

/** What a screen shows, and where the person is in it. */
export interface ScreenNow {
  deck: ShownDeck;
  at: Where | undefined;
  /** Whether the person may change what they see. */
  isEdited: boolean;
}

const nothing = (): void => {};

/** Whether a key presses the button that it is on. */
const isForButton = ({ target, key }: KeyboardEvent): boolean => target instanceof HTMLButtonElement && (key === " " || key === "Enter");

/** A deck that is read: the strip, the stage and the buttons, and where a person is in it. */
export class Screen {
  readonly element: HTMLElement;
  readonly strip: Strip;
  readonly stage: Stage;
  readonly bar: Bar;
  readonly #presenting: Presenting;
  readonly #said = make("p", { attributes: { class: "said", "aria-live": "polite" } });
  #deck: ShownDeck | undefined;
  #position: ShowPosition = { isShow: false, at: undefined };
  #canEdit = false;
  #drawn: (now: ScreenNow) => void = nothing;

  constructor(ports: ScreenPorts) {
    const does = (act: Act): void => {
      this.#act(act);
    };
    this.strip = new Strip({
      ...ports,
      pick: (deck, at) => {
        this.#go(deck, { isShow: false, at });
      },
    });
    this.stage = new Stage(ports);
    this.stage.onClick(() => {
      if (this.#position.isShow) does("next");
    });
    this.bar = new Bar(does);
    const main = make("main", { children: [this.stage.element, this.bar.element] });
    this.element = make("div", { attributes: { class: "screen", "data-mode": "browse" }, children: [this.strip.element, main, this.#said] });
    this.#presenting = new Presenting({
      element: this.element,
      timers: ports.timers,
      left: () => {
        does("leave");
      },
    });
    document.addEventListener("keydown", this.#pressed);
  }

  /** Lets the person change the deck by means of something that hears of all that is drawn. */
  edit(drawn: (now: ScreenNow) => void): void {
    this.#canEdit = true;
    this.#drawn = drawn;
  }

  /** Lets the person only read from now on. */
  stopEditing(): void {
    this.#canEdit = false;
    if (this.#deck !== undefined) this.#draw(this.#deck);
  }

  /** Says something to who does not see the screen. */
  say(words: string): void {
    this.#said.textContent = words;
  }

  /** Goes to a slide by its id. Stays when it is not there. */
  goTo(id: string | undefined): void {
    const at = this.#deck?.slides.find((slide) => slide.id === id);
    if (this.#deck !== undefined && at !== undefined && at !== this.#position.at) this.#go(this.#deck, { isShow: false, at });
  }

  show(now: DeckNow): void {
    const isFirst = this.#deck === undefined;
    this.#deck = shownDeck(now, this.#deck);
    const { canvas, slides } = this.#deck;
    this.element.style.setProperty("--slide-width", String(canvas.width));
    this.element.style.setProperty("--slide-height", String(canvas.height));
    this.#position = kept(slides, this.#position);
    this.strip.show(this.#deck);
    this.#draw(this.#deck);
    if (isFirst) this.stage.focus();
  }

  readonly #pressed = (event: KeyboardEvent): void => {
    const act = actOf(event, this.#position.isShow);
    if (act === undefined || event.defaultPrevented || isForButton(event)) return;
    event.preventDefault();
    this.#act(act);
  };

  #act(act: Act): void {
    if (this.#deck === undefined) return;
    const { slides } = this.#deck;
    const position = this.#position;
    if (act === "present" || act === "leave") this.#go(this.#deck, turned(slides, { ...position, isShow: act === "present" }));
    else this.#go(this.#deck, moved(slides, { position, move: act }));
  }

  #go(deck: ShownDeck, position: ShowPosition): void {
    const isStart = position.isShow && !this.#position.isShow;
    this.#position = position;
    this.#draw(deck);
    if (isStart) this.stage.focus();
    if (position.at !== undefined) this.say(position.at === "end" ? "End of the show" : nameOf(deck, position.at));
  }

  #draw(deck: ShownDeck): void {
    const { isShow, at } = this.#position;
    this.#presenting.set(isShow);
    this.strip.element.inert = isShow;
    this.strip.mark(at);
    this.stage.isHeld = this.#canEdit && !isShow;
    this.stage.show(deck, at);
    this.bar.show({ slides: deck.slides, at, isShow });
    this.#drawn({ deck, at, isEdited: this.stage.isHeld });
  }
}
