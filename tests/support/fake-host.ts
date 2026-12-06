import { PING } from "@agentpages/protocol";
import { expect } from "vitest";
import { counter, type Scripted } from "./bridge.ts";

/** What the view sent: a request with its `id`, a notification, or an answer. */
export interface Heard {
  id?: unknown;
  method?: unknown;
  params?: unknown;
  result?: unknown;
  error?: unknown;
}

/** The host of a view under test. It says only what a test tells it to. */
export interface FakeHost {
  send(data: unknown): Promise<void>;
  /** The next message of the view that no earlier call returned. */
  next(): Promise<Heard>;
  /** Answers a request of the view with `{ result }` or `{ error }`. */
  reply(request: Heard, answer: object): Promise<void>;
  /** Answers the view's next request, which must be of `method`, and returns that request. */
  answer(method: string, result: unknown): Promise<Heard>;
  /** Answers the view's next request, which must be of `method`, with an error, and returns that request. */
  refuse(method: string, error: unknown): Promise<Heard>;
  /** Sends a request and returns the view's answer to it. */
  ask(method: string, params?: unknown): Promise<Heard>;
  /** Everything the view sent that no call returned, once it has handled all that was sent to it. The view must be alive. */
  unread(): Promise<Heard[]>;
  /** Everything the view sent that no call returned, as of now. */
  held(): Heard[];
}

const hasId = (id: unknown) => (message: Heard): boolean => message.id === id;

const mailbox = (peer: Scripted): ((wanted: (message: Heard) => boolean) => Promise<Heard>) & { held: Heard[] } => {
  const held: Heard[] = [];
  const wakes: (() => void)[] = [];
  const read = async (): Promise<void> => {
    held.push(await peer.next());
    wakes.splice(0).forEach((wake) => {
      wake();
    });
    await read();
  };
  void read();
  const take = async (wanted: (message: Heard) => boolean): Promise<Heard> => {
    const found = held.find(wanted);
    if (found !== undefined) {
      held.splice(held.indexOf(found), 1);
      return found;
    }
    await new Promise<void>((resolve) => {
      wakes.push(resolve);
    });
    return take(wanted);
  };
  return Object.assign(take, { held });
};

export const fakeHost = (peer: Scripted): FakeHost => {
  const take = mailbox(peer);
  const id = counter("host-");
  const request = async (method: string): Promise<Heard> => {
    const heard = await take(() => true);
    expect(heard.method).toBe(method);
    return heard;
  };
  const reply = (heard: Heard, answer: object): Promise<void> => peer.send({ jsonrpc: "2.0", id: heard.id, ...answer });
  const ask = async (method: string, params?: unknown): Promise<Heard> => {
    const asked = id();
    await peer.send({ jsonrpc: "2.0", id: asked, method, params });
    return take(hasId(asked));
  };
  return {
    send: (data) => peer.send(data),
    next: () => take(() => true),
    reply,
    answer: async (method, result) => {
      const heard = await request(method);
      await reply(heard, { result });
      return heard;
    },
    refuse: async (method, error) => {
      const heard = await request(method);
      await reply(heard, { error });
      return heard;
    },
    ask,
    unread: async () => {
      await ask(PING);
      return [...take.held];
    },
    held: () => [...take.held],
  };
};
