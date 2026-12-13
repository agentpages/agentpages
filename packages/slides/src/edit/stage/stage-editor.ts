import { Overlay } from "../../arrange/overlay/overlay.js";
import type { Stage } from "../../view/stage.js";
import { followClipboard } from "./clipboard.js";
import { EditedSlide, type EditedSlidePorts } from "./edited-slide.js";
import { HELD_CSS } from "./held-css.js";
import { followHover } from "./hover.js";
import { followPointers } from "./pointer.js";
import { followStageKeys } from "./stage-keys.js";

const KEYS_IN_WORDS = "Tab selects the next element, Enter goes into a group and Escape out of it. Arrows move what is selected, with Shift further. Delete deletes it.";

type StageEditorPorts = Omit<EditedSlidePorts, "view" | "overlay"> & { stage: Stage };

/** Puts what people change a slide by on a stage. */
export const editStage = ({ stage, ...ports }: StageEditorPorts): EditedSlide => {
  const { view, box } = stage;
  const overlay = new Overlay();
  const edited = new EditedSlide({ ...ports, view, overlay });
  view.addStyle(HELD_CSS);
  view.onSettled(() => {
    edited.mark();
  });
  box.append(overlay.element);
  box.setAttribute("aria-description", KEYS_IN_WORDS);
  followPointers({ stage, edited, overlay });
  followHover({ stage, edited });
  followStageKeys({ stage, edited });
  followClipboard({ stage, edited });
  return edited;
};

/** Makes a stage one that a person changes a slide on, or one that only shows it. */
export const holdStage = ({ element, box, view }: Stage, isEdited: boolean): void => {
  element.classList.toggle("edited", isEdited);
  view.element.toggleAttribute("data-held", isEdited);
  box.setAttribute("role", isEdited ? "application" : "group");
  box.tabIndex = isEdited ? 0 : -1;
};
