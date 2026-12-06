import { PROTOCOL_VERSION } from "@agentpages/protocol";

export interface Started {
  origin: string;
  /** The data directory. */
  data: string;
  token: string;
}

/** What to do with a server that listens. */
export const welcome = ({ origin, data, token }: Started): string => `agentpages ${PROTOCOL_VERSION} on ${origin}
Data: ${data}

Connect Claude Code:
  claude mcp add --transport http agentpages ${origin}/mcp --header "Authorization: Bearer ${token}"

Sign in your browser, once:
  ${origin}/signin#${token}
`;
