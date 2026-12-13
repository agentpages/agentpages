import assert from "node:assert/strict";
import type { Socket } from "node:net";
import { isPublic } from "./public.js";

export interface Network {
  /** The origin of the deployment: the one place that a page may reach wherever it is, this computer included. */
  deployment: string;
  /** The address of a host name, or of an address itself. */
  lookup: (hostname: string) => Promise<{ address: string }>;
  /** Connects to an address, and never to a name. It rejects when nothing answers there. */
  dial: (to: { host: string; port: number }) => Promise<Socket>;
  /** The addresses of this computer, public ones included. */
  own: () => string[];
}

const BRACKETS = /[[\]]/gu;

/** The port of a URL. The URL of a tunnel always names it. */
const portOf = ({ protocol, port }: URL): number => Number(port || (protocol === "https:" ? "443" : "80"));

/** Whether a URL is of the deployment: its host or one under it, at its port. */
const isDeployment = (url: URL, deployment: URL): boolean =>
  portOf(url) === portOf(deployment) && `.${url.hostname}`.endsWith(`.${deployment.hostname}`);

/**
 * The one address `url` is dialed at, once it is known to be one a page may reach. Every host of the deployment is
 * dialed where its own name leads, so that a name under it opens no other address.
 */
const addressOf = async (url: URL, { deployment, lookup, own }: Network): Promise<string> => {
  const home = new URL(deployment);
  if (isDeployment(url, home)) return (await lookup(home.hostname)).address;
  const { address } = await lookup(url.hostname.replaceAll(BRACKETS, ""));
  assert.ok(isPublic(address) && !own().includes(address));
  return address;
};

/**
 * Connects to the host of a URL. The name is looked up once, and what is dialed is the address that was checked, so
 * that no later answer of a name server counts. It rejects when a page may not reach the address.
 */
export const reach = async (url: URL, network: Network): Promise<Socket> =>
  network.dial({ host: await addressOf(url, network), port: portOf(url) });
