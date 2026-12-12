import type { Screen, Shell } from "../types.js";
import { createPanel } from "./comments/panel.js";
import { createHeader } from "./header.js";
import { createLink } from "./link.js";
import type { Make } from "./make.js";
import { createNotice } from "./notice.js";
import type { Part } from "./part.js";

export interface Layout extends Pick<Part<Screen>, "show"> {
  /** What goes into the body. */
  elements: HTMLElement[];
}

export interface LayingOut {
  shell: Shell;
  /** Where the frame goes. */
  stage: HTMLElement;
  hasSession: boolean;
}

/** Everything the viewer sees of the shell, around the stage. */
export const createLayout = (make: Make, { shell, stage, hasSession }: LayingOut): Layout => {
  const header = createHeader(make, shell);
  const notice = createNotice(make, { hasSession, reload: shell.open });
  const close = (): void => {
    shell.toggleComments();
    header.button.focus();
  };
  const panel = createPanel(make, { shell, close });
  const link = createLink(make, shell.dismissLink);
  stage.append(notice.element, link.element);
  return {
    elements: [header.element, stage, panel.element],
    show: (screen) => {
      [header, notice, link, panel].forEach((part) => {
        part.show(screen);
      });
    },
  };
};
