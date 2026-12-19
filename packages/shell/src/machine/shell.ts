import type { Shell, ShellPorts } from "../types.js";
import { createModel } from "./model.js";
import { createViewing } from "./viewing.js";

/** The shell around one page for one viewer, without a DOM. Nothing happens before `open`. */
export const createShell = (ports: ShellPorts): Shell => {
  const model = createModel(ports);
  const { toggleComments, write, send, resolve, reopen, react, select, compose } = model.comments;
  return {
    ...createViewing(ports, model),
    reach: (reached) => {
      if (model.state.reached !== reached) model.change({ reached });
    },
    dismissLink: model.links.dismissLink,
    toggleComments,
    write,
    send,
    resolve,
    reopen,
    react,
    select,
    compose,
  };
};
