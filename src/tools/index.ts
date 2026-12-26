import type { McpServer } from "@modelcontextprotocol/server";
import type { CherwellApi } from "../api.js";
import { registerProfileTools } from "./profiles.js";
import { registerRecordTools } from "./records.js";
import type { ToolContext, ToolOptions } from "./shared.js";

export function registerTools(server: McpServer, api: CherwellApi, options: ToolOptions = {}): void {
  const context: ToolContext = { server, api, options };
  registerRecordTools(context);
  registerProfileTools(context);
}
