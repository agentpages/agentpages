import type { FrameChannel, Frames } from "@agentpages/client";
import type { Node } from "prosemirror-model";
import { AtomBlock } from "./atom.js";

const ACCESS: Record<"private" | "link-read" | "link-write", string> = {
  private: "Only its owner can open it",
  "link-read": "Anyone with the link can view it",
  "link-write": "Anyone with the link can edit it",
};

const REFUSED: Record<string, string> = {
  Forbidden: "This page is not shared with you, or its link no longer works.",
  NotFound: "This page no longer exists.",
};

/** The same sandbox as the frames of a host. */
const SANDBOX = "allow-scripts allow-same-origin";

/**
 * Passes the messages of the view in a frame along, and only those, to the origin of its address. The frame starts with a
 * document that goes to the view at the first message, which leaves the focus where the person types.
 */
const relay = (frame: HTMLIFrameElement, channel: FrameChannel): (() => void) => {
  const { origin } = new URL(frame.src);
  const heard = (event: MessageEvent): void => {
    if (event.source === frame.contentWindow && event.origin === origin) channel.send(event.data);
  };
  globalThis.addEventListener("message", heard);
  const post = (message: unknown): void => {
    frame.contentWindow?.postMessage(message, origin);
  };
  frame.addEventListener("load", () => { post("open"); }, { once: true });
  const stop = channel.listen(post);
  return () => {
    globalThis.removeEventListener("message", heard);
    stop();
  };
};

/** Another page, shown in a frame of its own by its link and opened by the reader as themselves, under its title and who may open it. */
export class EmbedView extends AtomBlock {
  readonly dom: HTMLElement = document.createElement("div");
  readonly #title = document.createElement("p");
  readonly #body = document.createElement("div");
  readonly #frames: Frames | undefined;
  #stop = (): void => {};
  #opening = 0;

  constructor(node: Node, frames: Frames | undefined) {
    super(node);
    this.#frames = frames;
    this.#title.className = "embed-title";
    this.#body.className = "embed-body";
    this.dom.append(this.#title, this.#body);
    this.dom.contentEditable = "false";
    this.show();
  }

  destroy(): void {
    this.#opening += 1;
    this.#stop();
  }

  protected ownParts(): Element[] {
    return [this.#body];
  }

  protected show(before?: Node): void {
    this.placed({ kind: "embed", url: String(this.node.attrs.url) });
    if (before?.attrs.url !== this.node.attrs.url) void this.#open(String(this.node.attrs.url));
  }

  #say(words: string): void {
    const said = document.createElement("p");
    said.className = "embed-refused";
    said.textContent = words;
    this.#body.replaceChildren(said);
  }

  async #open(url: string): Promise<void> {
    this.#stop();
    this.#opening += 1;
    const opening = this.#opening;
    this.#title.textContent = url;
    if (this.#frames === undefined) {
      this.#say("Pages can be shown here only where they are hosted.");
      return;
    }
    const opened = await this.#frames.open(url);
    if (opening !== this.#opening) return;
    if (!opened.ok) {
      this.#say((opened.fault.kind === "failure" ? REFUSED[opened.fault.failure.error] : undefined) ?? "This page could not be opened. Try again later.");
      return;
    }
    const { src, title, access, channel } = opened.value;
    this.#title.textContent = `${title} · ${ACCESS[access]}`;
    const frame = document.createElement("iframe");
    Object.assign(frame, { title, src });
    frame.setAttribute("sandbox", SANDBOX);
    frame.setAttribute("referrerpolicy", "no-referrer");
    this.#body.replaceChildren(frame);
    this.#stop = relay(frame, channel);
  }
}
