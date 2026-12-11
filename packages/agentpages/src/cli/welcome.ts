import { PROTOCOL_VERSION } from "@agentpages/protocol";

export interface Started {
  origin: string;
  /** The data directory. */
  data: string;
  token: string;
  /** Whether agents can see their pages. */
  pictures: boolean;
}

const NO_PICTURES = "off. Install the browser, about 100 MB: pnpm exec playwright install --only-shell chromium";

/** What to do with a server that listens. */
export const welcome = ({ origin, data, token, pictures }: Started): string => `agentpages ${PROTOCOL_VERSION} on ${origin}
Data: ${data}
Pictures: ${pictures ? "on" : NO_PICTURES}

Connect Claude Code:
  claude mcp add --transport http agentpages ${origin}/mcp --header "Authorization: Bearer ${token}"

Sign in your browser, once:
  ${origin}/signin#${token}
`;
