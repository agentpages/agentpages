import { expect, test } from "vitest";
import { showPictures } from "../support/pictures.ts";
import { editDeck } from "../support/slides-edit.ts";
import { onSlideIn, press } from "../support/slides-view.ts";

const FILES = [{ id: "arches", mimeType: "video/mp4", text: "a clip" }];

const controlsOf = (deck: Parameters<typeof onSlideIn>[0]): unknown => {
  const video = onSlideIn(deck, "video");
  return video instanceof HTMLVideoElement && [video.muted, video.controls];
};

test("[DECK-25] a video stays still on a slide that a person edits, and plays as it says once they show the slide", async () => {
  showPictures();
  const deck = await editDeck('<section><video src="file:arches" sound></video></section>', { files: FILES });
  const edited = controlsOf(deck);
  press("f");

  expect([edited, controlsOf(deck)]).toStrictEqual([[true, false], [false, true]]);
});
