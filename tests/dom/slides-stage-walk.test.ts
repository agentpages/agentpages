import { expect, test } from "vitest";
import { BOXES, boxed, editDeck, saidIn } from "../support/slides-edit.ts";
import { press } from "../support/slides-view.ts";

test("[DECK-67] Shift and Tab with nothing selected selects the last element", async () => {
  const deck = await editDeck(BOXES.replace("</section>", `${boxed("C", "left:500px;top:640px")}</section>`));
  press("Tab", { shiftKey: true });

  expect(saidIn(deck)).toBe("Group of 1, 3 of 3");
});

test("[DECK-67] Enter with nothing selected selects the first element", async () => {
  const deck = await editDeck(BOXES);
  press("Enter");

  expect(saidIn(deck)).toBe("Group of 1, 1 of 2");
});

test("[DECK-67] selecting all leaves out what is locked and what fills the slide", async () => {
  const backdrop = boxed("D", "left:0px;top:0px;width:1920px;height:1080px");
  const deck = await editDeck(`<section>${backdrop}${boxed("A", "left:200px;top:200px")}${boxed("B", "left:800px;top:240px").replace("<div", "<div locked")}${boxed("C", "left:500px;top:640px")}</section>`);
  press("a", { ctrlKey: true });

  expect(saidIn(deck)).toBe("2 selected");
});
