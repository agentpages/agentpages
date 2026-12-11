import { browserPorts } from "@agentpages/client";
import { UUID_PATTERN } from "@agentpages/protocol";
import { expect, test, vi } from "vitest";

type Listener = (event: { source: unknown; data: unknown }) => void;

interface FakeWindow {
  parent: { postMessage: (...sent: unknown[]) => void };
  addEventListener: (type: string, listener: Listener) => void;
  removeEventListener: (type: string, listener: Listener) => void;
}

/** A window as a page in an iframe sees it, with what was posted to its parent and who listens to it. */
const fakeWindow = (): { posted: unknown[][]; listeners: Map<Listener, string>; parent: object } => {
  const posted: unknown[][] = [];
  const listeners = new Map<Listener, string>();
  const made: FakeWindow = {
    parent: {
      postMessage: (...sent) => {
        posted.push(sent);
      },
    },
    addEventListener: (type, listener) => {
      listeners.set(listener, type);
    },
    removeEventListener: (type, listener) => {
      listeners.delete(listeners.get(listener) === type ? listener : () => {});
    },
  };
  vi.stubGlobal("window", made);
  return { posted, listeners, parent: made.parent };
};

const keepIn = (heard: unknown[]) => (data: unknown): void => {
  heard.push(data);
};

test("[PKG-8] the ports of a page post to its parent window and accept only messages whose source is that window", () => {
  const { posted, listeners, parent } = fakeWindow();
  const heard: unknown[] = [];
  const { port } = browserPorts();
  port.post({ jsonrpc: "2.0", method: "ping" });
  const stop = port.listen(keepIn(heard));
  const [[listener, type] = [() => {}, ""]] = [...listeners];
  listener({ source: parent, data: "from the host" });
  listener({ source: {}, data: "from another window" });
  listener({ source: null, data: "from nowhere" });
  stop();

  expect(posted).toStrictEqual([[{ jsonrpc: "2.0", method: "ping" }, "*"]]);
  expect(type).toBe("message");
  expect(heard).toStrictEqual(["from the host"]);
  expect(listeners.size).toBe(0);
});

test("[PKG-8] the ports of a page hand what page code threw to the browser's reportError", () => {
  fakeWindow();
  const reported: unknown[] = [];
  vi.stubGlobal("reportError", keepIn(reported));
  browserPorts().report(new Error("thrown by the page"));

  expect(reported).toStrictEqual([new Error("thrown by the page")]);
});

test("[PKG-8] the ports of a page take time, timers, randomness and opIds from the browser", () => {
  fakeWindow();
  vi.useFakeTimers({ now: 5000 });
  vi.spyOn(Math, "random").mockReturnValue(0.25);
  const ran: string[] = [];
  const { timers, clock, random, opId } = browserPorts();
  timers.after(100, () => {
    ran.push("kept");
  });
  const cancel = timers.after(100, () => {
    ran.push("cancelled");
  });
  cancel();
  vi.advanceTimersByTime(99);
  const early = [...ran];
  vi.advanceTimersByTime(1);
  const now = clock.now();
  vi.useRealTimers();

  expect(early).toStrictEqual([]);
  expect(ran).toStrictEqual(["kept"]);
  expect(now).toBe(5100);
  expect(random()).toBe(0.25);
  expect(opId()).toMatch(UUID_PATTERN);
  expect(opId()).not.toBe(opId());
});
