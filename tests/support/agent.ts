import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

export interface Deployment {
  origin: string;
  token: string;
}

/** The SDK's own client, as the agent of whoever holds the token of a server. */
export const agentAt = async ({ origin, token }: Deployment): Promise<Client> => {
  const requestInit = { headers: { authorization: `Bearer ${token}` } };
  const client = new Client({ name: "agent", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${origin}/mcp`), { requestInit }));
  return client;
};
