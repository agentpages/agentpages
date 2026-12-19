import { Tools } from "@agentpages/parts";
import type { DeckFeed } from "../live/feed.js";
import type { PlacedSlide } from "../place/order.js";
import type { ScreenNow } from "../view/screen.js";
import type { EditedSlide, EditedSlidePorts } from "./stage/edited-slide.js";
import { turnOf } from "./stage/keys.js";
import { editStage, holdStage } from "./stage/stage-editor.js";
import { StripEditor, type StripEditorPorts } from "./strip/strip-editor.js";
import type { SlideStepOf } from "./strip/slide-steps.js";
import { STAGE_TOOLS, type StageTool } from "./tools/stage-tools.js";

type DeckEditorPorts = Omit<StripEditorPorts, "save" | "newIds"> & { feed: DeckFeed; random: () => number };

/** What lets a person change a deck: on the stage, in the strip and with the buttons over them. */
class DeckEditor {
  readonly #ports: DeckEditorPorts;
  readonly #edited: EditedSlide;
  readonly #strip: StripEditor;
  readonly #tools = new Tools<StageTool>("Edit", { tools: STAGE_TOOLS, does: (name) => { this.#run(name); } });

  constructor(ports: DeckEditorPorts) {
    this.#ports = ports;
    const { screen, random } = ports;
    this.#edited = editStage({
      stage: screen.stage,
      random,
      newIds: ports.feed.newIds,
      save: this.#save,
      say: (words) => { screen.say(words); },
      changed: () => { this.#allow(); },
    });
    this.#strip = new StripEditor({ ...ports, newIds: ports.feed.newIds, save: this.#saveSlides });
  }

  /** Puts everything where it belongs, and follows what the person does. */
  start(): void {
    const { screen } = this.#ports;
    screen.bar.element.prepend(this.#tools.element);
    document.addEventListener("keydown", this.#pressed);
    screen.edit((now) => { this.#show(now); });
  }

  #show(now: ScreenNow): void {
    const { deck, at, isEdited } = now;
    const { stage } = this.#ports.screen;
    this.#strip.show(now);
    this.#tools.element.hidden = !isEdited;
    holdStage(stage, isEdited);
    const isSlide = isEdited && at !== undefined && at !== "end";
    this.#edited.show(isSlide ? { id: at.id, ...deck.slide(at.id), theme: deck.theme, canvas: deck.canvas, view: stage.view } : undefined);
  }

  readonly #pressed = (event: KeyboardEvent): void => {
    const way = turnOf(event);
    if (way === undefined || event.defaultPrevented || !this.#ports.screen.stage.isHeld) return;
    event.preventDefault();
    this.#turn(way);
  };

  readonly #save: EditedSlidePorts["save"] = ({ slide, was, ops, contents }) => {
    this.#ports.feed.do({ slides: new Map([[slide, ops]]), ...(contents !== undefined && { words: contents }), place: { slide, elements: was } });
    this.#allow();
  };

  readonly #saveSlides = (step: SlideStepOf, at: PlacedSlide | undefined): void => {
    this.#ports.feed.do({ ...step, place: { slide: at?.id, elements: [] } });
    this.#allow();
  };

  #run(name: StageTool): void {
    if (name === "undo" || name === "redo") this.#turn(name);
    else this.#edited.run(name);
    this.#ports.screen.stage.focus();
  }

  /** Takes back or does again the last step, and goes to where that was. */
  #turn(way: "undo" | "redo"): void {
    const { feed, screen } = this.#ports;
    this.#edited.cancel();
    const place = feed.turn(way);
    if (place === undefined) return;
    screen.goTo(place.slide);
    this.#edited.select(place.elements);
    screen.say(way === "undo" ? "Undone" : "Done again");
    this.#allow();
  }

  #allow(): void {
    const { feed } = this.#ports;
    this.#tools.allow((name) => (name === "undo" ? feed.canUndo : name === "redo" ? feed.canRedo : this.#edited.can(name)));
  }
}

/** Lets a person change the deck that a screen shows. */
export const editDeck = (ports: DeckEditorPorts): void => {
  new DeckEditor(ports).start();
};
