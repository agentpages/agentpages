import type { Agent, Visitor } from "@agentpages/server";

/** Who makes a request. An agent and a viewer who are one person have one subject. */
export interface Authenticator {
  /** The agent a request to `/mcp` is from. Undefined when it proves none. */
  agent(request: Request): Promise<Agent | undefined>;
  /** The viewer a browser request is from. Anonymous without proof, and undefined when the proof is wrong. */
  visitor(request: Request): Promise<Visitor | undefined>;
  /** Answers a request to a path the authenticator owns, such as `/signin`. Only the main origin asks it. */
  respond(request: Request): Promise<Response | undefined>;
}

const asUser = <P extends { subject: string }>(principal: P): P => ({ ...principal, subject: `user:${principal.subject}` });

/** `authenticator`, whose subjects can never be one the server uses itself. */
export const namespaced = (authenticator: Authenticator): Authenticator => ({
  agent: async (request) => {
    const principal = await authenticator.agent(request);
    return principal && asUser(principal);
  },
  visitor: async (request) => {
    const principal = await authenticator.visitor(request);
    return principal?.kind === "viewer" ? asUser(principal) : principal;
  },
  respond: (request) => authenticator.respond(request),
});
