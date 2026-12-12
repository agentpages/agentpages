import { type Comments, createComments } from "../comments/comments.js";
import type { Embedded, Notice, PageScreen, Screen, ShellPorts } from "../types.js";
import { createLinks, type Links } from "./links.js";

interface State {
  reached: boolean;
  notice?: Notice | undefined;
  page?: Omit<PageScreen, "comments"> | undefined;
  embedded?: Embedded | undefined;
  link?: string | undefined;
}

export interface Model {
  state: Readonly<State>;
  comments: Comments;
  links: Links;
  /** Changes the state and shows what it looks like now. */
  change: (changed: Partial<State>) => void;
}

const isWaiting = (notice: Notice | undefined): boolean => notice === undefined || notice === "opening";

const noticeOf = ({ reached, notice }: State): Notice | undefined => (!reached && isWaiting(notice) ? "reconnecting" : notice);

/** What the shell knows, and how it looks. */
export const createModel = (ports: ShellPorts): Model => {
  const state: State = { reached: true };
  const screen = (): Screen => {
    const { page, link } = state;
    const notice = noticeOf(state);
    return {
      ...(link !== undefined && { link }),
      ...(notice && { notice }),
      ...(page && { page: { ...page, comments: comments.screen() } }),
    };
  };
  const change = (changed: Partial<State>): void => {
    Object.assign(state, changed);
    ports.show(screen());
  };
  const comments = createComments(ports, {
    changed: () => {
      change({});
    },
    isOpen: () => state.page !== undefined && state.notice !== "signed-out",
  });
  return { state, comments, links: createLinks(ports, { state, change }), change };
};
