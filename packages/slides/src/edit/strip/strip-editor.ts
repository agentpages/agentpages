import { type ToolButton, Tools } from "@agentpages/parts";
import type { Timers } from "@agentpages/protocol";
import type { PlacedSlide } from "../../place/order.js";
import { nameOf } from "../../view/name.js";
import type { Screen, ScreenNow } from "../../view/screen.js";
import { createIds } from "../step/copies.js";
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
  random: () => number;
  /** Saves a step that was done at a slide. */
  save: (step: SlideStepOf, at: PlacedSlide | undefined) => void;
}

const KEYS: Readonly<Record<string, SlideTool>> = { Delete: "delete", Backspace: "delete", "Mod+d": "duplicate" };

const WAYS: Readonly<Record<string, 1 | -1>> = { "Alt+ArrowDown": 1, "Alt+ArrowRight": 1, "Alt+ArrowUp": -1, "Alt+ArrowLeft": -1 };

const chordOf = ({ key, metaKey, ctrlKey, altKey }: KeyboardEvent): string => `${metaKey || ctrlKey ? "Mod+" : ""}${altKey ? "Alt+" : ""}${key}`;

const isOnSlide = (target: EventTarget | null): boolean => target instanceof Element && target.closest("[data-slide]") !== null;

/** Adds, copies, skips, deletes and moves the slides of a deck in its strip. */
export class StripEditor {
  readonly #ports: StripEditorPorts;
  readonly #tools: Tools<SlideTool>;
  #now: ScreenNow | undefined;

  constructor(ports: StripEditorPorts) {
    this.#ports = ports;
    const { screen, timers } = ports;
    const { element } = screen.strip;
    this.#tools = new Tools("Slide", { tools: SLIDE_TOOLS, does: (name) => { this.#run(name); } });
    element.prepend(this.#tools.element);
    element.addEventListener("keydown", this.#pressed);
    followDrags({
      strip: element,
      timers,
      isOn: () => this.#now?.isEdited === true,
      click: (id) => {
        screen.goTo(id);
        element.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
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
    this.#tools.allow((name) => name === "add" || this.#at !== undefined);
    this.#tools.press("skip", this.#at?.isSkipped === true);
  }

  get #at(): PlacedSlide | undefined {
    return this.#now?.at === "end" ? undefined : this.#now?.at;
  }

  #current(): string {
    const { deck } = this.#now ?? {};
    return deck === undefined || this.#at === undefined ? "" : nameOf(deck, this.#at);
  }

  get #lines(): ReturnType<typeof linesOf> {
    return linesOf(this.#now?.deck.runs ?? []);
  }

  readonly #pressed = (event: KeyboardEvent): void => {
    const [tool, by] = [KEYS[chordOf(event)], WAYS[chordOf(event)]];
    if (this.#now?.isEdited !== true || !isOnSlide(event.target)) return;
    if (tool !== undefined || by !== undefined) event.preventDefault();
    if (tool !== undefined) this.#run(tool);
    if (by !== undefined) this.#shift(by);
  };

  #run(tool: SlideTool): void {
    const at = this.#at;
    if (tool === "add" || at === undefined) this.#add(at);
    else if (tool === "duplicate") this.#copy(at);
    else if (tool === "skip") this.#save({ step: skipStep(at), done: at.isSkipped ? "Shown again" : "Skipped in a show" });
    else this.#save({ step: removeStep(at), done: "Slide deleted" });
  }

  #add(at: PlacedSlide | undefined): void {
    const id = this.#newId();
    this.#save({ step: addStep(id, { after: at, like: at && this.#now?.deck.slide(at.id) }), done: "Slide added", to: id });
  }

  #copy(of: PlacedSlide): void {
    const [id, now] = [this.#newId(), this.#now?.deck.slide(of.id)];
    if (now !== undefined) this.#save({ step: copyStep(id, { of, now }), done: "Slide duplicated", to: id });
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
    const { element } = screen.strip;
    const wasOnSlide = isOnSlide(document.activeElement);
    save(step, this.#at);
    screen.goTo(to);
    if (wasOnSlide) element.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
    screen.say(`${done}. ${this.#current()}`);
  }

  #newId(): string {
    return createIds(this.#lines.map(({ id }) => id), this.#ports.random)();
  }
}
