import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { expect, test } from "vitest";
import { ended, type Ended, newFolder } from "./support/cli.ts";
import { occupying } from "./support/sockets.ts";
import { besides } from "./support/sqlite.ts";

const said = (message: string): Ended => ({ code: 1, said: `agentpages: ${message}\n`, output: "" });

test.each(["127.0.0.1", "::1"])("[CMD-3] a port in use on %s ends it, and its database is closed", async (host) => {
  const folder = newFolder();
  const { server, port } = await occupying(host);
  const result = await ended({ folder, args: ["--port", String(port), "--data", join(folder, "data")] });
  server.close();

  expect({ ...result, output: "" }).toStrictEqual(said(`Port ${port} cannot be used. Choose another with --port: listen EADDRINUSE: address already in use ${host}:${port}`));
  expect(besides(join(folder, "data", "pages.sqlite"))).toStrictEqual([]);
});

test.each(["22.15.1", "22.9.0", "8.0.0"])("[CMD-3] Node %s is too old", async (node) => {
  const result = await ended({ folder: newFolder(), args: ["--help"], node });

  expect(result).toStrictEqual(said(`Node 22.16 or later is needed, and this is Node ${node}.`));
});

test.each(["22.16", "22.16.0", "23.0.0", "100.0.0"])("[CMD-3] Node %s is not too old", async (node) => {
  const { code } = await ended({ folder: newFolder(), args: ["--help"], node });

  expect(code).toBe(0);
});

test.each(["0", "65536", "1.5", "a"])("[CMD-2] --port %s ends it", async (port) => {
  const result = await ended({ folder: newFolder(), args: ["--port", port] });

  expect(result).toStrictEqual(said(`--port is a number from 1 to 65535, not '${port}'.`));
});

const oneLineError = async (args: string[]): Promise<{ code: number; text: string; singleLine: boolean }> => {
  const { code, said: line } = await ended({ folder: newFolder(), args });
  return { code, text: line.slice(0, -1), singleLine: line.indexOf("\n") === line.length - 1 };
};

test.each([
  [["--nope"], "Unknown option '--nope'"],
  [["nope"], "Unexpected argument 'nope'"],
  [["--port"], "Option '--port <value>' argument missing"],
  [["--a\n\nb"], "Unknown option '--a b'"],
])("[CMD-2] the arguments %j end it, with one line", async (args, why) => {
  expect(await oneLineError(args)).toStrictEqual({
    code: 1,
    text: expect.stringContaining(`agentpages: Run agentpages --help: ${why}`) as unknown,
    singleLine: true,
  });
});

test("[CMD-2] an --origin that pages cannot be under ends it", async () => {
  const result = await ended({ folder: newFolder(), args: ["--origin", "http://pages.example"] });

  expect(result).toStrictEqual(said("--origin cannot be used: origin must be https:// and a host name, with nothing after it but a port, such as https://pages.example, not 'http://pages.example'. Only localhost may be http://."));
});

test.each(["-1", "30", "1.5", "a"])("[CMD-2] --max-wait %s ends it", async (seconds) => {
  const result = await ended({ folder: newFolder(), args: [`--max-wait=${seconds}`] });

  expect(result).toStrictEqual(said(`--max-wait is a number of seconds from 0 to 29, not '${seconds}'.`));
});

const helpOn = ({ port, origin, data, wait = "25" }: Record<"port" | "origin" | "data", string> & { wait?: string }): string => `Serves the pages that agents publish, on this computer.

Usage: agentpages [--port <number>] [--origin <url>] [--data <directory>] [--max-wait <seconds>]
       agentpages mcp [--port <number>] [--data <directory>] [--max-wait <seconds>]
       agentpages signin [--port <number>] [--data <directory>]

  --port      The port to listen on: ${port}
  --origin    Where browsers and agents reach it, when a proxy with TLS is in front: ${origin}
  --data      The directory of the pages and the secrets: ${data}
  --max-wait  How long it holds a request of a page that waits for a change, for a proxy that cuts off sooner: ${wait}
  --help      Show this
`;

const signinHelpOn = ({ port, data }: Record<"port" | "data", string>): string => `Prints the browser sign-in link for the local agentpages server.

Usage: agentpages signin [--port <number>] [--data <directory>]

  --port      The port of the local server: ${port}
  --data      The directory of the pages and the secrets: ${data}
  --help      Show this
`;

const mcpHelpOn = ({ port, data, wait = "25" }: Record<"port" | "data", string> & { wait?: string }): string => `Connects an MCP client over stdio to the local agentpages server.

Usage: agentpages mcp [--port <number>] [--data <directory>] [--max-wait <seconds>]

  --port      The port of the local server: ${port}
  --data      The directory of the pages and the secrets: ${data}
  --max-wait  How long the server holds a waiting page request, in seconds: ${wait}
  --help      Show this
`;

test.each([
  [[], { port: "4747", origin: "http://localhost:4747", data: join(homedir(), ".agentpages") }],
  [["--port", "1", "--data", "here"], { port: "1", origin: "http://localhost:1", data: resolve("here") }],
  [["--max-wait", "0"], { port: "4747", origin: "http://localhost:4747", data: join(homedir(), ".agentpages"), wait: "0" }],
  [["--max-wait", "29"], { port: "4747", origin: "http://localhost:4747", data: join(homedir(), ".agentpages"), wait: "29" }],
  [["--port", "80"], { port: "80", origin: "http://localhost", data: join(homedir(), ".agentpages") }],
  [["--port", "65535", "--origin", "https://pages.example"], { port: "65535", origin: "https://pages.example", data: join(homedir(), ".agentpages") }],
])("[CMD-2] --help after %j shows the flags and starts nothing", async (args, flags) => {
  const result = await ended({ folder: newFolder(), args: [...args, "--help"] });

  expect(result).toStrictEqual({ code: 0, said: "", output: helpOn(flags) });
  expect(existsSync(resolve("here"))).toBe(false);
});

test.each([
  [[], { port: "4747", data: join(homedir(), ".agentpages") }],
  [["--port", "5123", "--data", "here-mcp", "--max-wait", "12"], { port: "5123", data: resolve("here-mcp"), wait: "12" }],
])("[CMD-2] mcp --help after %j shows the mcp flags and starts nothing", async (args, flags) => {
  const result = await ended({ folder: newFolder(), args: ["mcp", ...args, "--help"] });

  expect(result).toStrictEqual({ code: 0, said: "", output: mcpHelpOn(flags) });
  expect(existsSync(resolve("here-mcp"))).toBe(false);
});

test.each([
  [["mcp", "--origin", "https://pages.example"], "Unknown option '--origin'"],
  [["mcp", "extra"], "Unexpected argument 'extra'"],
])("[CMD-2] mcp arguments %j end it, with one line", async (args, why) => {
  expect(await oneLineError(args)).toStrictEqual({
    code: 1,
    text: expect.stringContaining(`agentpages: Run agentpages mcp --help: ${why}`) as unknown,
    singleLine: true,
  });
});

test("[CMD-2] signin --help shows the signin flags and starts nothing", async () => {
  const result = await ended({ folder: newFolder(), args: ["signin", "--port", "5123", "--data", "here-signin", "--help"] });

  expect(result).toStrictEqual({ code: 0, said: "", output: signinHelpOn({ port: "5123", data: resolve("here-signin") }) });
  expect(existsSync(resolve("here-signin"))).toBe(false);
});

test("[CMD-2] mcp --port 0 ends it", async () => {
  const result = await ended({ folder: newFolder(), args: ["mcp", "--port", "0"] });

  expect(result).toStrictEqual(said("--port is a number from 1 to 65535, not '0'."));
});

const endedAt = (folder: string, data: string): Promise<Ended> => ended({ folder, args: ["--data", data] });

const GOOD = { subject: "s", name: "n", token: "t".repeat(32), key: "k".repeat(32) };

test.each([
  ["nothing", ""],
  ["what is not JSON", '{"token":"secret"'],
  ["what is not an object", "[]"],
  ["a short token", JSON.stringify({ ...GOOD, token: "secret" })],
  ["a short key", JSON.stringify({ ...GOOD, key: "secret" })],
  ...Object.keys(GOOD).map((name): [string, string] => [`no ${name}`, JSON.stringify({ ...GOOD, [name]: undefined })]),
])("[CMD-3] a secrets.json of %s ends it, and stays as it is", async (_, text) => {
  const folder = newFolder();
  const path = join(folder, "secrets.json");
  writeFileSync(path, text);
  const result = await endedAt(folder, folder);

  expect(result).toStrictEqual(
    said(`The data directory ${folder} cannot be used: ${path} does not hold the secrets of agentpages. Repair it, or move it away to start as a new user.`),
  );
  expect(readFileSync(path, "utf8")).toBe(text);
});

test("[CMD-3] a data directory that cannot be made ends it", async () => {
  const folder = newFolder();
  const data = join(folder, "shell.js", "data");
  const result = await endedAt(folder, data);

  expect(result).toStrictEqual(said(`The data directory ${data} cannot be used: ENOTDIR: not a directory, mkdir '${data}'`));
});

test("[CMD-3] a data directory that cannot be written ends it", async () => {
  const folder = newFolder();
  const data = join(folder, "data");
  mkdirSync(data);
  chmodSync(data, 0o500);
  const result = await endedAt(folder, data);

  expect(result).toStrictEqual(said(`The data directory ${data} cannot be used: EACCES: permission denied, open '${join(data, "secrets.json")}'`));
});

test("[CMD-3] browser code that is not there ends it", async () => {
  const folder = join(newFolder(), "none");
  const result = await ended({ folder, args: ["--data", folder] });

  expect(result).toStrictEqual(said(`The browser code is not built: ENOENT: no such file or directory, open '${join(folder, "shell.js")}'`));
});
