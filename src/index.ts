#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { AttachmentDirectory } from "./attachment-files.js";
import { loadConfig } from "./config.js";
import { TokenManager } from "./auth.js";
import { CherwellClient } from "./client.js";
import { CherwellApi } from "./api.js";
import { SERVER_INSTRUCTIONS } from "./instructions.js";
import { ProfileStore } from "./profiles.js";
import { registerTools } from "./tools/index.js";

async function main(): Promise<void> {
  // stdout is the MCP protocol channel — all diagnostics must go to stderr.
  const config = loadConfig();

  const server = new McpServer(
    { name: "cherwell-mcp", version: "0.1.0" },
    { instructions: SERVER_INSTRUCTIONS }
  );
  const api = new CherwellApi(new CherwellClient(config, new TokenManager(config)));
  registerTools(server, api, {
    readOnly: config.readOnly,
    profiles: new ProfileStore(config.profilesFile, config.baseUrl),
    attachmentDirectory: config.attachmentsDir ? new AttachmentDirectory(config.attachmentsDir) : undefined,
  });

  await server.connect(new StdioServerTransport());
  console.error(`cherwell-mcp: connected via stdio (Cherwell host: ${config.baseUrl})`);
}

main().catch((error: unknown) => {
  console.error(`cherwell-mcp failed to start: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
