import type { PageInfo } from "@agentpages/protocol";
import { type Comments, createComments } from "../comments/comments.js";
import type { Embedded, Notice, Screen, ShellPorts } from "../types.js";

interface State {
  reached: boolean;
  notice?: Notice | undefined;
  page?: PageInfo | undefined;
  embedded?: Embedded | undefined;
}

export interface Model {
  state: Readonly<State>;
  comments: Comments;
  /** Changes the state and shows what it looks like now. */
  change: (changed: Partial<State>) => void;
}

const isWaiting = (notice: Notice | undefined): boolean => notice === undefined || notice === "opening";

const noticeOf = ({ reached, notice }: State): Notice | undefined => (!reached && isWaiting(notice) ? "reconnecting" : notice);

/** What the shell knows, and how it looks. */
export const createModel = (ports: ShellPorts): Model => {
  const state: State = { reached: true };
  const screen = (): Screen => {
    const { page } = state;
    const notice = noticeOf(state);
    return {
      ...(notice && { notice }),
      ...(page && { page: { title: page.title, access: page.access, comments: comments.screen() } }),
    };
  };
  const change = (changed: Partial<State>): void => {
    Object.assign(state, changed);
    ports.show(screen());
  };
  const comments = createComments(ports, () => {
    change({});
  });
  return { state, comments, change };
};
