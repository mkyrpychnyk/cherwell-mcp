import type { McpServer } from "@modelcontextprotocol/server";
import type { CherwellApi } from "../api.js";
import { registerRecordTools } from "./records.js";

export function registerTools(server: McpServer, api: CherwellApi): void {
  registerRecordTools(server, api);
}
