import type { Timers } from "@agentpages/protocol";
import type { Area } from "../../arrange/geometry/area.js";
import { type Slot, slotAt } from "../../arrange/flow/slot.js";
import { scrollAtEdges } from "../../arrange/gesture/edge-scroll.js";
import { type DragActs, followPointer, type PointerNow } from "../../arrange/gesture/follow.js";
import { awaitHold } from "../../arrange/gesture/hold.js";
import { make } from "../../dom/make.js";

/** A slide that is dragged, and where it would go. */
interface StripDrop {
  slide: string;
  /** The line of the strip that it comes beside, by the id of that. */
  beside: string;
  side: Slot["side"];
}

interface StripDragPorts {
  strip: HTMLElement;
  timers: Timers;
  /** Whether a person may change the order now. */
  isOn: () => boolean;
  click: (slide: string) => void;
  drop: (drop: StripDrop) => void;
}

const idOf = ({ dataset }: HTMLElement): string => dataset.slide ?? dataset.section ?? "";

const areaOf = (element: HTMLElement): Area => element.getBoundingClientRect();

/** How far from a slide the line shows that says where another one goes, in px. */
const GAP = 3;

class StripDrag {
  readonly #ports: StripDragPorts;
  readonly #line = make("div", { attributes: { class: "slot", "aria-hidden": "true" } });
  #isDragging = false;

  constructor(ports: StripDragPorts) {
    this.#ports = ports;
    this.#line.hidden = true;
  }

  follow(): void {
    const { strip } = this.#ports;
    strip.append(this.#line);
    strip.addEventListener("pointerdown", this.#pressed);
    strip.addEventListener("touchmove", (event) => {
      if (this.#isDragging) event.preventDefault();
    }, { passive: false });
  }

  readonly #pressed = (event: PointerEvent): void => {
    const { strip, timers, isOn, click } = this.#ports;
    const item = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-slide]") : null;
    if (!isOn() || item === null || event.button !== 0 || !event.isPrimary) return;
    const tapped = (): void => {
      click(idOf(item));
    };
    if (event.pointerType === "touch") awaitHold({ on: strip, pressed: event, timers, tapped, held: () => { this.#follow(item, event); } });
    else this.#follow(item, event);
  };

  #follow(item: HTMLElement, pressed: PointerEvent): void {
    const isTouch = pressed.pointerType === "touch";
    this.#isDragging = isTouch;
    item.classList.toggle("held", isTouch);
    followPointer({
      on: this.#ports.strip,
      pressed,
      begin: () => this.#begin(item),
      click: () => {
        this.#end(item);
        this.#ports.click(idOf(item));
      },
    });
  }

  #begin(item: HTMLElement): DragActs {
    const { strip, drop } = this.#ports;
    let [now, place]: [PointerNow | undefined, StripDrop | undefined] = [undefined, undefined];
    const show = (): void => {
      if (now !== undefined) place = this.#placeAt(item, now);
    };
    const stop = scrollAtEdges(strip, { at: () => now?.at ?? { x: Number.NaN, y: Number.NaN }, scrolled: show });
    const end = (): void => {
      stop();
      this.#end(item);
    };
    item.classList.add("held");
    return {
      move: (to) => {
        now = to;
        show();
      },
      drop: () => {
        end();
        if (place !== undefined) drop(place);
      },
      cancel: end,
    };
  }

  #end(item: HTMLElement): void {
    this.#isDragging = false;
    this.#line.hidden = true;
    item.classList.remove("held");
  }

  /** Shows where a slide goes that is let go here. */
  #placeAt(item: HTMLElement, { at }: PointerNow): StripDrop | undefined {
    const { strip } = this.#ports;
    const others = [...strip.querySelectorAll<HTMLElement>("li")].filter((one) => one !== item);
    const axis = getComputedStyle(item.parentElement ?? strip).flexDirection === "row" ? "x" : "y";
    const slot = slotAt(at, { areas: others.map(areaOf), axis, gap: GAP });
    const beside = slot && others[slot.beside];
    this.#line.hidden = slot === undefined;
    if (slot === undefined || beside === undefined) return undefined;
    const [{ left, top }, { line }] = [strip.getBoundingClientRect(), slot];
    this.#line.style.transform = `translate(${String(line.left - left + strip.scrollLeft)}px, ${String(line.top - top + strip.scrollTop)}px)`;
    this.#line.style.width = `${String(line.width)}px`;
    this.#line.style.height = `${String(line.height)}px`;
    return { slide: idOf(item), beside: idOf(beside), side: slot.side };
  }
}

/** Lets a person drag the slides of a strip into another order. A finger first holds a slide, as it scrolls the strip else. */
export const followDrags = (ports: StripDragPorts): void => {
  new StripDrag(ports).follow();
};
