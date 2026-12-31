import { type ToolButton, Tools } from "@agentpages/parts";
import type { Timers } from "@agentpages/protocol";
import type { PlacedSlide } from "../../place/order.js";
import { nameOf } from "../../view/name.js";
import type { Screen, ScreenNow } from "../../view/screen.js";
import { addStep, copyStep, removeStep, reorderStep, skipStep, type SlideStepOf } from "./slide-steps.js";
import { linesOf, placeBeyond, type StripPlace, targetAt } from "./strip-places.js";
import { followDrags } from "./strip-drag.js";

type SlideTool = "add" | "duplicate" | "skip" | "delete";

const SLIDE_TOOLS: readonly ToolButton<SlideTool>[] = [
  { name: "add", label: "Add a slide", icon: "M10 4v12M4 10h12" },
  { name: "duplicate", label: "Duplicate the slide", icon: "M7 7h9.5v9.5H7zM13 7V3.5H3.5V13H7" },
  { name: "skip", label: "Skip the slide in a show", icon: "M2.5 10c2-3.5 4.5-5 7.5-5s5.5 1.5 7.5 5c-2 3.5-4.5 5-7.5 5s-5.5-1.5-7.5-5zM4 16.5l12-13" },
  { name: "delete", label: "Delete the slide", icon: "M3.5 5.5h13M8 5.5v-2h4v2M5 5.5l.8 11h8.4l.8-11" },
];

export interface StripEditorPorts {
  screen: Screen;
  timers: Timers;
  /** Makes ids that nothing in the deck has or had. */
  newIds: () => () => string;
  /** Saves a step that was done at a slide. */
  save: (step: SlideStepOf, at: PlacedSlide | undefined) => void;
}

/** What a key does to the slide that has the focus: a tool, or a step up or down. */
const KEYS = new Map<string, SlideTool | 1 | -1>([
  ["Delete", "delete"],
  ["Backspace", "delete"],
  ["Mod+d", "duplicate"],
  ["Alt+ArrowDown", 1],
  ["Alt+ArrowRight", 1],
  ["Alt+ArrowUp", -1],
  ["Alt+ArrowLeft", -1],
]);

const chordOf = ({ key, metaKey, ctrlKey, altKey }: KeyboardEvent): string => `${metaKey || ctrlKey ? "Mod+" : ""}${altKey ? "Alt+" : ""}${key}`;

const isOnSlide = (target: EventTarget | null): boolean => target instanceof Element && target.closest("[data-slide]") !== null;

/** Gives the focus to the slide of the strip that a person is at, if there is one. */
const focusMarked = (strip: HTMLElement): void => {
  strip.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
};

/** The strip of a deck that is drawn, with what changes its slides. */
export class ShownStrip {
  readonly #ports: StripEditorPorts;
  readonly #tools: Tools<SlideTool>;
  #now: ScreenNow;

  constructor(ports: StripEditorPorts, now: ScreenNow) {
    this.#ports = ports;
    this.#now = now;
    const { screen, timers } = ports;
    const { element } = screen.strip;
    this.#tools = new Tools("Slide", { tools: SLIDE_TOOLS, does: (name) => { this.#actions[name]?.(); } });
    element.prepend(this.#tools.element);
    element.addEventListener("keydown", this.#pressed);
    followDrags({
      strip: element,
      timers,
      isOn: () => this.#now.isEdited,
      click: (id) => {
        screen.goTo(id);
        focusMarked(element);
      },
      drop: ({ slide, beside, side }) => {
        const line = this.#lines.find(({ id }) => id === beside);
        if (line !== undefined) this.#put(slide, { beside: line, side });
      },
    });
  }

  show(now: ScreenNow): void {
    this.#now = now;
    this.#tools.element.hidden = !now.isEdited;
    const actions = this.#actions;
    this.#tools.allow((name) => actions[name] !== undefined);
    this.#tools.press("skip", this.#at?.isSkipped === true);
  }

  get #at(): PlacedSlide | undefined {
    const { at } = this.#now;
    return at === "end" ? undefined : at;
  }

  #current(): string {
    const at = this.#at;
    return at === undefined ? "" : nameOf(this.#now.deck, at);
  }

  get #lines(): ReturnType<typeof linesOf> {
    return linesOf(this.#now.deck.runs);
  }

  readonly #pressed = (event: KeyboardEvent): void => {
    const key = KEYS.get(chordOf(event));
    if (key === undefined || !this.#now.isEdited || !isOnSlide(event.target)) return;
    event.preventDefault();
    if (typeof key === "number") this.#shift(key);
    else this.#actions[key]?.();
  };

  get #actions(): Partial<Record<SlideTool, () => void>> {
    const at = this.#at;
    const add = (): void => { this.#add(at); };
    if (at === undefined) return { add };
    return {
      add,
      duplicate: () => { this.#copy(at); },
      skip: () => { this.#save({ step: skipStep(at), done: at.isSkipped ? "Shown again" : "Skipped in a show" }); },
      delete: () => { this.#save({ step: removeStep(at), done: "Slide deleted" }); },
    };
  }

  #add(at: PlacedSlide | undefined): void {
    const id = this.#ports.newIds()();
    this.#save({ step: addStep(id, { after: at, like: at && this.#now.deck.slide(at.id) }), done: "Slide added", to: id });
  }

  #copy(of: PlacedSlide): void {
    const newId = this.#ports.newIds();
    const id = newId();
    this.#save({ step: copyStep(id, { of, now: this.#now.deck.slide(of.id), newId }), done: "Slide duplicated", to: id });
  }

  /** Moves the slide that the person is at one step up or down. */
  #shift(by: 1 | -1): void {
    const slide = this.#at?.id;
    const place = slide === undefined ? undefined : placeBeyond(this.#lines, { slide, by });
    if (slide !== undefined && place !== undefined) this.#put(slide, place);
  }

  #put(slide: string, place: StripPlace): void {
    const at = targetAt(this.#lines, { slide, place });
    if (at !== undefined) this.#save({ step: reorderStep(slide, at), done: "Slide moved", to: slide });
  }

  #save({ step, done, to }: { step: SlideStepOf; done: string; to?: string }): void {
    const { screen, save } = this.#ports;
    const wasOnSlide = isOnSlide(document.activeElement);
    save(step, this.#at);
    screen.goTo(to);
    if (wasOnSlide) focusMarked(screen.strip.element);
    screen.say(`${done}. ${this.#current()}`);
  }
}
