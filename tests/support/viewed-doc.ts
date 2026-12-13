import { connect } from "@agentpages/client";
import { createDocSession, type DocStatus } from "@agentpages/doc";
import type { HostPorts } from "@agentpages/host";
import type { Port } from "@agentpages/protocol";
import type * as Y from "yjs";
import { counter, LOOKING, ROOM, manualTimers, portPair } from "./bridge.ts";
import { uuid } from "./store.ts";

/** A document page as its view has it. */
export interface ViewedDoc {
  body: Y.Text | null;
  status: DocStatus;
  /** Every message the view got, oldest first. */
  heard: unknown[];
  /** What callbacks of the page threw. */
  reported: unknown[];
  /** Asks the host who the viewer is. */
  identify: () => Promise<unknown>;
  /** Moves the time of the view and its host on. */
  advance: (ms: number) => void;
}

const recordingPort = (port: Port, heard: unknown[]): Port => ({
  ...port,
  listen: (receive) =>
    port.listen((data) => {
      heard.push(data);
      receive(data);
    }),
});

/** The view of a document, connected to the host that `host` starts on the ports it gets. */
export const viewDoc = async (host: (ports: HostPorts) => void): Promise<ViewedDoc> => {
  const [near, far] = portPair();
  const [timers, time, opIds] = [manualTimers(), { now: 0 }, counter()];
  const [heard, reported]: [unknown[], unknown[]] = [[], []];
  const ports = { timers, random: () => 0.5 };
  host({ ...ports, now: timers.now, sight: LOOKING, places: ROOM, port: far, id: counter("host-") });
  const report = (error: unknown): void => { reported.push(error); };
  const { state, identity, capability } = await connect({ ...ports, port: recordingPort(near, heard), clock: { now: () => time.now }, opId: () => uuid(opIds()), report });
  if (state === undefined || capability.state === undefined) throw new Error("The client has no state.");
  const session = createDocSession({ timers, state, access: capability.access, maxUpdateBytes: capability.state.maxUpdateBytes });
  const viewed: Pick<ViewedDoc, "body" | "status"> = { body: null, status: { saved: true, current: false, readOnly: false } };
  session.watch((body, status) => {
    Object.assign(viewed, { body, status });
  });
  const advance = (ms: number): void => {
    time.now += ms;
    timers.advance(ms);
  };
  return Object.assign(viewed, { heard, reported, advance, identify: () => Promise.resolve(identity?.get()) });
};
