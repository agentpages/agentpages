import { BlockList, isIPv4 } from "node:net";

/**
 * The IPv4 addresses that are not of the public internet.
 *
 * https://www.iana.org/assignments/iana-ipv4-special-registry
 */
const SPECIAL_IPV4: [string, number][] = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
];

/**
 * The IPv6 addresses inside `2000::/3` that are not of the public internet, or that lead to an IPv4 address.
 *
 * https://www.iana.org/assignments/iana-ipv6-special-registry
 */
const SPECIAL_IPV6: [string, number][] = [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
];

const special = new BlockList();

SPECIAL_IPV4.forEach(([net, prefix]) => {
  special.addSubnet(net, prefix, "ipv4");
});

SPECIAL_IPV6.forEach(([net, prefix]) => {
  special.addSubnet(net, prefix, "ipv6");
});

/** The only IPv6 addresses the public internet has. */
const global = new BlockList();

global.addSubnet("2000::", 3, "ipv6");

/** Whether an address is of the public internet: not private, loopback, link-local or of any other special use. */
export const isPublic = (address: string): boolean =>
  isIPv4(address) ? !special.check(address, "ipv4") : global.check(address, "ipv6") && !special.check(address, "ipv6");
