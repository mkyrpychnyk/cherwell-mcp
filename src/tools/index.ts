import type { McpServer } from "@modelcontextprotocol/server";
import type { CherwellApi } from "../api.js";
import { registerAttachmentTools } from "./attachments.js";
import { registerDirectoryTools } from "./directory.js";
import { registerProfileTools } from "./profiles.js";
import { registerRecordTools } from "./records.js";
import { registerSchemaTools } from "./schema.js";
import { registerSearchTools } from "./searches.js";
import type { ToolContext, ToolOptions } from "./shared.js";

export function registerTools(server: McpServer, api: CherwellApi, options: ToolOptions = {}): void {
  const context: ToolContext = { server, api, options };
  registerRecordTools(context);
  registerSearchTools(context);
  registerAttachmentTools(context);
  registerDirectoryTools(context);
  registerProfileTools(context);
  registerSchemaTools(context);
}
