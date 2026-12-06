export interface Post {
  fetch: typeof fetch;
  address: string;
  body: object;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

/** What a server made of a post. Empty when the network failed, or when the body of a success is not JSON. */
export interface Posted {
  status?: number;
  /** The JSON of a response with status 200. */
  body?: unknown;
}

const send = async ({ fetch, address, body, headers, ...init }: Post): Promise<Posted> => {
  const response = await fetch(address, {
    ...init,
    method: "POST",
    credentials: "omit",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const { status } = response;
  return status === 200 ? { status, body: await response.json() } : { status };
};

/** Posts JSON, with no credential but the ones in `headers`. */
export const postJson = (post: Post): Promise<Posted> => send(post).catch(() => ({}));
