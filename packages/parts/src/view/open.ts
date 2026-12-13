import { type Client, type ClientPorts, connect, type State } from "@agentpages/client";
import { make } from "../dom/make.js";

interface Opening {
  ports: ClientPorts;
  /** What a person is told when there is nothing to show. */
  closed: string;
  /** Shows the page, once its host was reached. */
  show: (state: State, client: Client) => void;
}

/** Connects a view to its host and shows the page in an element, or says there that it cannot. */
export const openView = async (element: Element, { ports, closed, show }: Opening): Promise<void> => {
  const [connected] = await Promise.allSettled([connect(ports)]);
  const client = connected.status === "fulfilled" ? connected.value : undefined;
  if (client?.state === undefined) element.append(make("p", { attributes: { role: "alert" }, children: [closed] }));
  else show(client.state, client);
};
