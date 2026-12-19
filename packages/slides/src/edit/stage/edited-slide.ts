import type { HandNow } from "@agentpages/parts";
import { SlideScene, type SceneSource } from "../scene/scene.js";
import type { SlideStep } from "../step/step.js";
import { COMMANDS, type SelectionCommand } from "./commands.js";
import { type Begin, Doing } from "./doing.js";
import { type MarkedStage, showMarks } from "./marks.js";
import { placeInWords, selectionInWords } from "./say.js";
import { Selection } from "./selection.js";
import { type WalkStep, walked } from "./walk.js";

export interface EditedSlidePorts extends MarkedStage {
  random: () => number;
  /** Makes ids that nothing in the deck has or had. */
  newIds: () => () => string;
  /** Saves a step that was done to what is selected, and shows the slide after it. */
  save: (step: SlideStep & { slide: string; was: readonly string[] }) => void;
  say: (words: string) => void;
  /** Called when something else is selected, or the slide is another. */
  changed: () => void;
}

const isSame = (one: SceneSource | undefined, other: SceneSource): boolean => one?.id === other.id && one.slide === other.slide && one.contents === other.contents && one.theme === other.theme;

/** The slide on the stage while a person changes it: what is selected, and what is being done to that. */
export class EditedSlide {
  readonly random: () => number;
  readonly newIds: () => () => string;
  readonly #ports: EditedSlidePorts;
  readonly #selection = new Selection();
  #scene: SlideScene | undefined;
  #doing: Doing | undefined;
  #hovered: string | undefined;

  constructor(ports: EditedSlidePorts) {
    this.#ports = ports;
    this.random = ports.random;
    this.newIds = ports.newIds;
  }

  get scene(): SlideScene | undefined {
    return this.#scene;
  }

  get selected(): readonly string[] {
    return this.#selection.ids;
  }

  /** What the selection stands in, from the outside in. */
  get around(): string[] {
    return this.#scene === undefined ? [] : this.#selection.aroundIn(this.#scene);
  }

  /** Takes the slide as it was drawn. Undefined when there is none to change. */
  show(source: SceneSource | undefined): void {
    if (source === undefined) this.#leave();
    else if (!isSame(this.#scene?.source, source)) this.#take(source);
    this.mark();
    this.#ports.changed();
  }

  select(ids: readonly string[]): void {
    if (this.#scene === undefined || !this.#selection.set(this.#scene, ids)) return;
    this.#hovered = undefined;
    this.#ports.say(selectionInWords(this.#scene, this.selected));
    this.mark();
    this.#ports.changed();
  }

  walk(way: WalkStep): boolean {
    const scene = this.#scene;
    const to = scene && walked(way, { scene, selected: this.selected[0] });
    if (to !== undefined) this.select(to);
    return to !== undefined;
  }

  can(command: SelectionCommand): boolean {
    return this.#scene !== undefined && COMMANDS[command].applies({ scene: this.#scene, ids: this.selected });
  }

  /** Does something to what is selected, when that can be done. */
  run(command: SelectionCommand): void {
    const scene = this.#scene;
    if (scene === undefined || !this.can(command)) return;
    this.take(COMMANDS[command].step({ scene, ids: this.selected, newId: this.newIds() }), COMMANDS[command].done);
  }

  /** Saves a step and says what it did. */
  take(step: SlideStep, done: string): void {
    const scene = this.#scene;
    if (scene === undefined || step.ops.length === 0) return;
    this.#ports.save({ ...step, slide: scene.source.id, was: this.selected });
    this.select(step.selects);
    this.#ports.say(done);
  }

  /** Shows what a click would select, or with nothing given that it would select nothing. */
  hover(id?: string): void {
    if (id === this.#hovered) return;
    this.#hovered = id;
    this.mark();
  }

  /** Begins something that ends when the person lets go. */
  start(begin: Begin): void {
    const act = this.#scene && begin(this.#scene);
    if (act === undefined) return;
    this.#hovered = undefined;
    this.#doing = new Doing(begin, { act, view: this.#ports.view });
  }

  move(now: HandNow): void {
    if (this.#doing === undefined) return;
    this.#doing.move(now);
    const { selects } = this.#doing.shown;
    if (selects === undefined) this.mark();
    else this.#frame(selects);
  }

  drop(): void {
    const ops = this.#doing?.drop() ?? [];
    this.#doing = undefined;
    this.take({ ops, selects: this.selected }, "");
    if (this.#scene !== undefined && ops.length > 0) this.#ports.say(placeInWords(this.#scene, this.selected));
    this.mark();
  }

  cancel(): void {
    this.#doing?.cancel();
    this.#doing = undefined;
    this.mark();
  }

  /** Shows over the slide what is selected and what is being done. */
  mark(): void {
    showMarks(this.#ports, { scene: this.#scene, selected: this.selected, hovered: this.#hovered, doing: this.#doing?.shown });
  }

  /** Selects what a frame takes in while it is drawn. It is said once, when that changes. */
  #frame(ids: readonly string[]): void {
    this.select(ids);
    this.mark();
  }

  #leave(): void {
    this.cancel();
    this.#scene = undefined;
    this.#selection.clear();
  }

  #take(source: SceneSource): void {
    if (this.#scene !== undefined && this.#scene.source.id !== source.id) this.#leave();
    const scene = new SlideScene(source);
    this.#scene = scene;
    if (this.#hovered !== undefined && !scene.has(this.#hovered)) this.#hovered = undefined;
    this.#selection.set(scene, this.selected);
    if (this.#doing === undefined || this.#doing.resume(scene)) return;
    this.#doing = undefined;
    this.#ports.say("Someone deleted what you had hold of");
  }
}
