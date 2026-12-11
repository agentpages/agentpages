import type { Socket } from "node:net";
import { isPublic } from "./public.js";

export interface Network {
  /** The origin of the deployment: the one place on this computer that a page may reach. */
  deployment: string;
  /** The address of a host name, or of an address itself. */
  lookup: (hostname: string) => Promise<{ address: string }>;
  /** Connects to an address, and never to a name. It rejects when nothing answers there. */
  dial: (to: { host: string; port: number }) => Promise<Socket>;
  /** The addresses of this computer, public ones included. */
  own: () => string[];
}

const LOOPBACK = "127.0.0.1";

const BRACKETS = /^\[|\]$/gu;

/** Whether a URL is of the deployment: its host or one under it, at its port. */
const isDeployment = ({ hostname, port }: URL, deployment: URL): boolean =>
  port === deployment.port && `.${hostname}`.endsWith(`.${deployment.hostname}`);

/** The one address `url` is dialed at, once it is known to be one a page may reach. */
const addressOf = async (url: URL, { deployment, lookup, own }: Network): Promise<string> => {
  if (isDeployment(url, new URL(deployment))) return LOOPBACK;
  const { address } = await lookup(url.hostname.replaceAll(BRACKETS, ""));
  if (!isPublic(address) || own().includes(address)) throw new Error("A page may not reach this address.");
  return address;
};

/**
 * Connects to the host of a URL. The name is looked up once, and what is dialed is the address that was checked, so
 * that no later answer of a name server counts. It rejects when a page may not reach the address.
 */
export const reach = async (url: URL, network: Network): Promise<Socket> =>
  network.dial({ host: await addressOf(url, network), port: Number(url.port || "80") });
