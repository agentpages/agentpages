/** A refusal that says nothing but its status. */
export const refusal = (status: number, headers: Record<string, string> = {}): Response => new Response(null, { status, headers });
