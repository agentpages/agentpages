import type { Shell, ShellPorts } from "../types.js";
import type { Model } from "./model.js";

export interface Links extends Pick<Shell, "dismissLink"> {
  /** Opens a link of the page, or shows it when the viewer did not click, unless one is shown already. */
  openLink: (url: string) => void;
}

export const createLinks = (ports: ShellPorts, { state, change }: Pick<Model, "state" | "change">): Links => ({
  openLink: (url) => {
    if (!ports.openLink(url) && state.link === undefined) change({ link: url });
  },
  dismissLink: () => {
    change({ link: undefined });
  },
});
