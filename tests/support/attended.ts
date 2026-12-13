import type { Answer, Capability, Heads, Here, Present } from "@agentpages/protocol";
import { answer, CAPABILITY, gate, initialize, SHOWN, settle, subject, type Subject, tick } from "./host.ts";
import { PRESENCE } from "./presence.ts";

export const PRESENT: Capability = { ...CAPABILITY, presence: PRESENCE };

/** The first id a host chooses is that of its view. */
export const VIEW_ID = "host-1";

/** Another view. */
export const CAROL: Present = { key: "carol", name: "Carol", data: { at: 1 } };

/** The heads of a page, and who is there. */
export const here = (told: Partial<Here> = {}, counted: Partial<Heads> = {}): Answer => ({
  kind: "result",
  result: { version: SHOWN, seq: 0, comments: 2, ...counted, here: { mark: "a.0", others: [], isSet: true, nextMs: 50, ...told } },
});

/** That carol is here. */
export const BESIDE: Answer = here({ mark: "a.1", others: [CAROL] });

const SET = "agentpages/presence/set";
export const OTHERS = "agentpages/presence/others";

/** What the Store was asked by one operation. */
export const inputsOf = ({ hosts }: Subject, name: string): unknown[] => hosts.filter(({ operation }) => operation === name).map(({ input }) => input);

/** The data of every set the Store got. */
export const setsOf = (served: Subject): unknown[] => inputsOf(served, "presence_set").map((input) => Object.assign({ data: {} }, input).data);

/** Has the view of a host show something. */
export const show = ({ view }: Subject, data: unknown): Promise<void> => view.send({ jsonrpc: "2.0", method: SET, params: { data } });

export interface Attended {
  served: Subject;
  /** Answers the request the Store holds, after which it holds the next one. */
  news: (told: Answer) => Promise<void>;
}

/** A host with a view that is initialized, whose next request for the heads the Store holds. */
export const attended = async (serving: Parameters<typeof subject>[0] = {}): Promise<Attended> => {
  const served = subject({ capability: PRESENT, first: here(), ...serving });
  await answer(served.view, await initialize(served.view));
  const held = { gate: gate<Answer>() };
  const hold = (): void => {
    held.gate = gate<Answer>();
    served.store.heads = held.gate.promise;
  };
  hold();
  await tick(served, 0);
  return {
    served,
    news: async (told) => {
      const { open } = held.gate;
      hold();
      open(told);
      await settle();
    },
  };
};
