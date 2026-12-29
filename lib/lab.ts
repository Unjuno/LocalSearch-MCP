export type Bindings = {
  DB: D1Database;
  WEB_ENABLED?: boolean;
  ABLATION?: boolean;
  MCP_PROFILE?: "lean" | "full" | "compact";
  WEB_STRATEGY?: "adaptive";
};
