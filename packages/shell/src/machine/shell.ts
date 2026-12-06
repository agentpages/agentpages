import type { Shell, ShellPorts } from "../types.js";
import { createModel } from "./model.js";
import { createViewing } from "./viewing.js";

/** The shell around one page for one viewer, without a DOM. Nothing happens before `open`. */
export const createShell = (ports: ShellPorts): Shell => {
  const model = createModel(ports);
  const { toggleComments, write, send, resolve } = model.comments;
  const open = createViewing(ports, model);
  return {
    open: () => void open(),
    reach: (reached) => {
      if (model.state.reached !== reached) model.change({ reached });
    },
    toggleComments,
    write,
    send,
    resolve,
  };
};
