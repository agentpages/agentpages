import { PROTOCOL_VERSION } from "@agentpages/protocol";

export interface Started {
  origin: string;
  /** The data directory. */
  data: string;
  token: string;
  /** Why agents cannot see their pages. Undefined when they can. */
  problem: string | undefined;
}

const MISSING = "Executable doesn't exist";

const INSTALL = "Install the browser, about 100 MB: pnpm exec playwright install --only-shell chromium";

const picturesWith = (problem: string | undefined): string => {
  if (problem === undefined) return "on";
  return `off. ${problem.includes(MISSING) ? INSTALL : `The browser does not start: ${problem}`}`;
};

/** What to do with a server that listens. */
export const welcome = ({ origin, data, token, problem }: Started): string => `agentpages ${PROTOCOL_VERSION} on ${origin}
Data: ${data}
Pictures: ${picturesWith(problem)}

Connect Claude Code:
  claude mcp add --transport http agentpages ${origin}/mcp --header "Authorization: Bearer ${token}"

Sign in your browser, once:
  ${origin}/signin#${token}
`;
