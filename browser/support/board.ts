import type { FrameLocator, Locator, Page } from "@playwright/test";
import type { NewThing } from "@agentpages/things";
import type { Deployment } from "../../tests/support/agent.ts";
import { type BoardWriter, boardWriter, inserting } from "../../tests/support/drawn-boards.ts";
import { inTurn } from "../../tests/support/store.ts";
import { PHOTO, publishTyped, type TypedPage } from "./typed-page.ts";

/** A board that an agent published, and that it has a copy of. */
export interface PublishedBoard extends TypedPage {
  /** Edits the board, as one commit. */
  edit: (...ops: Parameters<BoardWriter>) => Promise<void>;
}

/** How many elements go into one update, which has a limit. */
const AT_ONCE = 250;

/** Publishes a board with some elements on it, and the photo `dusk`. */
export const publishBoard = async (deployment: Deployment, elements: readonly NewThing[]): Promise<PublishedBoard> => {
  const [board, write] = [await publishTyped(deployment, { typeId: "whiteboard", title: "Board" }), boardWriter()];
  const edit: PublishedBoard["edit"] = (...ops) => board.commit([write(...ops)]);
  await board.putFile("dusk", PHOTO);
  const parts = Array.from({ length: Math.ceil(elements.length / AT_ONCE) }, (_, at) => elements.slice(at * AT_ONCE, (at + 1) * AT_ONCE));
  await inTurn(parts, (part) => edit(inserting(...part)));
  return { ...board, edit };
};

/** Opens a board, and resolves with its view once it is read. */
export const openBoard = async (page: Page, { url }: TypedPage): Promise<FrameLocator> => {
  await page.goto(url);
  const view = page.frameLocator("iframe");
  await view.locator(".world > *, .note:visible").first().waitFor();
  return view;
};

export const elementIn = (view: FrameLocator, id: string): Locator => view.locator(`[data-id="${id}"]`);

/** Opens a board with some elements to a person who changes it. */
export const editBoard = async (page: Page, { command, elements }: { command: Deployment; elements: readonly NewThing[] }): Promise<{ board: PublishedBoard; view: FrameLocator }> => {
  const board = await publishBoard(command, elements);
  return { board, view: await openBoard(page, board) };
};
