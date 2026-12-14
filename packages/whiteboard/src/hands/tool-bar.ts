import { make, Tools } from "@agentpages/parts";
import type { LiveBoard } from "../live/live-board.js";
import { BOARD_TOOLS, type BoardTool, CHANGES } from "./tools.js";

interface ToolBarPorts {
  /** What the tools are for. It shows which one the pointer has. */
  on: HTMLElement;
  live: LiveBoard;
  turn: (way: "undo" | "redo") => void;
}

/** The tools, which of them the pointer has, and the buttons that take back a step. */
export class ToolBar {
  readonly element: HTMLElement;
  readonly #ports: ToolBarPorts;
  readonly #tools: Tools<BoardTool>;
  readonly #changes: Tools<"undo" | "redo">;
  #taken: BoardTool = "select";
  #isSpaceHeld = false;

  constructor(ports: ToolBarPorts) {
    this.#ports = ports;
    this.#tools = new Tools("Tools", { tools: BOARD_TOOLS, does: this.take });
    this.#changes = new Tools("Changes", { tools: CHANGES, does: ports.turn });
    this.element = make("div", { attributes: { class: "bar" }, children: [this.#tools.element, this.#changes.element] });
    this.#tools.press(this.#taken, true);
    this.#show();
  }

  /** The tool that the pointer has now: while Space is held, the hand. */
  get tool(): BoardTool {
    return this.#isSpaceHeld ? "hand" : this.#taken;
  }

  readonly take = (tool: BoardTool): void => {
    this.#tools.press(this.#taken, false);
    this.#taken = tool;
    this.#tools.press(tool, true);
    this.#show();
  };

  holdSpace(isHeld: boolean): void {
    this.#isSpaceHeld = isHeld;
    this.#show();
  }

  /** Lets a person press only what would do something. */
  changed(): void {
    const { live } = this.#ports;
    this.#changes.allow((way) => (way === "undo" ? live.canUndo : live.canRedo));
  }

  #show(): void {
    this.#ports.on.dataset.tool = this.tool;
  }
}
