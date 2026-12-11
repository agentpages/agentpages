import { type Client, type ClientPorts, connect, type State } from "@agentpages/client";
import type { StateLimits } from "@agentpages/protocol";
import { mountDocEditor } from "./editor.js";

interface WithState extends Client {
  state: State;
  capability: Client["capability"] & { state: StateLimits };
}

const hasState = (client: Partial<Client>): client is WithState => client.state !== undefined;

const sayItFailed = (element: Element): void => {
  const message = element.ownerDocument.createElement("p");
  message.setAttribute("role", "alert");
  message.textContent = "This document could not be opened. Reload the page to try again.";
  element.append(message);
};

/** The view of the type `doc`: connects to the host and fills an element with the editor, or says that it cannot. */
export const mountDocView = async (element: Element, ports: ClientPorts): Promise<void> => {
  const client = await connect(ports).catch((): Partial<Client> => ({}));
  if (!hasState(client)) {
    sayItFailed(element);
    return;
  }
  const { state, capability, openLink } = client;
  mountDocEditor(element, {
    ...ports,
    state,
    limits: { ...capability.state, ...capability.limits },
    access: capability.access,
    ids: ports.opId,
    openLink: (url) => void openLink?.(url),
  });
};
