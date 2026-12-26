import { McpServer, InMemoryTransport } from "@modelcontextprotocol/server";
import { Client } from "@modelcontextprotocol/client";
import { CherwellApi } from "../../src/api.js";
import { TokenManager } from "../../src/auth.js";
import { CherwellClient } from "../../src/client.js";
import { registerTools } from "../../src/tools/index.js";
import type { ToolOptions } from "../../src/tools/shared.js";
import { testConfig } from "./mock-fetch.js";

export interface ToolContent {
  type: string;
  text: string;
  data?: string;
  mimeType?: string;
}

export interface ToolResult {
  isError?: boolean;
  content: ToolContent[];
}

export interface Harness {
  call(name: string, args?: Record<string, unknown>): Promise<ToolResult>;
  /** Calls a tool that must succeed and parses its JSON output. */
  json(name: string, args?: Record<string, unknown>): Promise<any>;
  close(): Promise<void>;
}

/** Connects a real MCP client to the tools over an in-memory transport. */
export async function connectTools(options: ToolOptions = {}): Promise<Harness> {
  const config = testConfig();
  const server = new McpServer({ name: "cherwell-mcp-test", version: "0.0.0" });
  registerTools(server, new CherwellApi(new CherwellClient(config, new TokenManager(config))), options);
  const client = new Client({ name: "test-client", version: "0.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

  const call = async (name: string, args: Record<string, unknown> = {}) =>
    (await client.callTool({ name, arguments: args })) as unknown as ToolResult;

  return {
    call,
    async json(name, args) {
      const result = await call(name, args);
      if (result.isError) {
        throw new Error(`${name} failed: ${result.content[0].text}`);
      }
      return JSON.parse(result.content[0].text);
    },
    async close() {
      await client.close();
      await server.close();
    },
  };
}
