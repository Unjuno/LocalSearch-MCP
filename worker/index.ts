import { json, mcp } from "../lib/bridge";
import { VERSION } from "../lib/budget";
import type { Bindings } from "../lib/lab";

// Private service binding. Only the trusted gateway authenticates the request.
// The application accepts a verified subject, never an inbound user ID header.
type Env = Bindings & {
  AUTH?: { verify(request: Request): Promise<string | null> };
  OWNER_SUBJECT?: string;
};
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const owner = env?.OWNER_SUBJECT;
    if (!env?.DB || typeof env.AUTH?.verify !== "function" ||
        typeof owner !== "string" || !owner.trim() || owner.trim() !== owner ||
        owner.startsWith("@") || owner === "REPLACE_ME")
      return json({ error: "Hosting not configured" }, 503);
    let subject: unknown;
    try {
      // No request body or application-specific identity headers go to the verifier.
      const headers = new Headers();
      for (const key of ["authorization", "cookie"]) {
        const value = request.headers.get(key);
        if (value) headers.set(key, value);
      }
      const proof = new Request(request.url, { method: request.method, headers });
      subject = await env.AUTH.verify(proof);
    } catch {
      return json({ error: "Authentication unavailable" }, 503);
    }
    if (subject !== owner) return json({ error: "Access denied" }, 403);
    const path = new URL(request.url).pathname;
    if (path === "/" && request.method === "GET")
      return json({ name: "local-search-mcp", version: VERSION });
    if (path === "/mcp" && request.method === "POST") return mcp(request, env, owner);
    return json({ error: "Not found" }, 404);
  },
};
