import { type Board, ELEMENTS, type OrderStep } from "@agentpages/board";
import { adding } from "../session/outcome.js";
import type { Session } from "../session/session.js";
import { APART, copiesOf, shiftedThings, thingsOf } from "./copies.js";
import { groupOps, groupsIn, ungroupOps } from "./group.js";
import { orderOps } from "./order.js";

const ORDERED: Readonly<Record<OrderStep, string>> = { forward: "Brought forward", back: "Sent back", front: "Brought to the front", rear: "Sent to the back" };

interface CommandPorts {
  session: Session;
  newIds: () => () => string;
}

/** What is done at once to all that is selected. */
export class Commands {
  readonly #ports: CommandPorts;

  constructor(ports: CommandPorts) {
    this.#ports = ports;
  }

  readonly delete = (): void => {
    this.#do((_, ids) => {
      this.#ports.session.run([{ op: "delete", root: ELEMENTS, ids: [...ids], force: true }], "Deleted");
    });
  };

  /** Puts copies of elements over them, a little aside, in the group that they are in. */
  readonly duplicate = (): void => {
    this.#do((board, ids) => {
      const { session, newIds } = this.#ports;
      const copies = copiesOf(shiftedThings(thingsOf(board, ids), APART), newIds());
      session.run([adding(copies, session.around.at(-1) ?? null)], "Duplicated");
    });
  };

  readonly order = (step: OrderStep): void => {
    this.#do((board, ids) => {
      this.#ports.session.run(orderOps(board, { ids, step }), ORDERED[step]);
    });
  };

  readonly group = (): void => {
    this.#do((board, ids) => {
      this.#ports.session.run(groupOps(board, { ids, id: this.#ports.newIds()() }), "Grouped");
    });
  };

  readonly ungroup = (): void => {
    this.#do((board, ids) => {
      const { session } = this.#ports;
      const groups = groupsIn(board, ids);
      const freed = groups.flatMap((group) => board.childrenOf(group));
      session.select([...ids.filter((id) => !groups.includes(id)), ...freed]);
      session.run(ungroupOps(board, groups), "Ungrouped");
    });
  };

  #do(act: (board: Board, ids: readonly string[]) => void): void {
    const { board, selected } = this.#ports.session;
    if (board !== undefined && selected.length > 0) act(board, [...selected]);
  }
}
