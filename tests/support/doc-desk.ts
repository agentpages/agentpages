import { createDocSession, type DocSession, type DocStatus } from "@agentpages/doc";
import type * as Y from "yjs";
import { writeIn } from "./body.ts";
import { type Company, type LiveDoc, liveDoc, type Person } from "./live-doc.ts";

/** The session of a person, without an editor, and what it last told. */
export interface Desk {
  session: DocSession;
  body: Y.Text | null;
  status?: DocStatus;
}

/** Some people who have a document open, each at a desk. */
export const desksOf = (company: Pick<Company<Desk>, "viewers" | "maxUpdateBytes">): Promise<LiveDoc<Desk>> =>
  liveDoc<Desk>({
    ...company,
    random: () => 0.5,
    open: (tools) => {
      const session = createDocSession({ ...tools, access: "write" }, "main");
      const desk: Desk = { session, body: null };
      session.watch((body, status) => {
        Object.assign(desk, { body, status });
      });
      return desk;
    },
  });

export const add = ({ opened }: Person<Desk>, block: [string, string]): void => {
  writeIn(opened.body, block);
};
