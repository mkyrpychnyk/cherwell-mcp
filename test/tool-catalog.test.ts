import { describe, expect, it } from "vitest";
import { McpServer, InMemoryTransport } from "@modelcontextprotocol/server";
import { Client } from "@modelcontextprotocol/client";
import { CherwellApi } from "../src/api.js";
import { TokenManager } from "../src/auth.js";
import { CherwellClient } from "../src/client.js";
import { registerTools } from "../src/tools/index.js";
import { AttachmentDirectory } from "../src/attachment-files.js";
import { ProfileStore } from "../src/profiles.js";
import type { ToolOptions } from "../src/tools/shared.js";
import { testConfig } from "./helpers/mock-fetch.js";

const READ_TOOLS = [
  "get_attachment",
  "get_user",
  "get_user_teams",
  "list_attachments",
  "list_teams",
  "get_business_object",
  "get_business_object_template",
  "list_business_object_summaries",
  "list_object_profiles",
  "list_saved_searches",
  "quick_search",
  "run_saved_search",
  "search_business_objects",
];
// Write only local files, so they stay available in read-only mode.
const LOCAL_TOOLS = ["get_schema_map", "delete_object_profile", "save_object_profile"];
const ADDITIVE_TOOLS = ["get_schema_map", "create_business_object", "save_object_profile", "upload_attachment", "add_user_to_team"];
const DESTRUCTIVE_TOOLS = ["remove_user_from_team", "delete_attachment", "delete_business_object", "delete_object_profile", "update_business_object"];

const ALL_TOOLS = [...READ_TOOLS, ...ADDITIVE_TOOLS, ...DESTRUCTIVE_TOOLS].sort();

async function listTools(options: ToolOptions) {
  const config = testConfig();
  const server = new McpServer({ name: "catalog-test", version: "0.0.0" });
  registerTools(server, new CherwellApi(new CherwellClient(config, new TokenManager(config))), {
    profiles: new ProfileStore(config.profilesFile, config.baseUrl),
    schemaMaps: { directory: "unused-schemas", host: "csm.example.com" },
    attachmentDirectory: new AttachmentDirectory("unused-attachments"),
    ...options,
  });
  const client = new Client({ name: "test-client", version: "0.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  try {
    return (await client.listTools()).tools;
  } finally {
    await client.close();
    await server.close();
  }
}

const names = (tools: { name: string }[]) => tools.map((tool) => tool.name).sort();

describe("tool catalog", () => {
  it("exposes every tool by default", async () => {
    expect(names(await listTools({}))).toEqual(ALL_TOOLS);
  });

  it("does not register Cherwell-modifying tools in read-only mode", async () => {
    expect(names(await listTools({ readOnly: true }))).toEqual([...READ_TOOLS, ...LOCAL_TOOLS].sort());
  });

  it("has the documented number of tools", async () => {
    expect(await listTools({})).toHaveLength(23);
    expect(await listTools({ readOnly: true })).toHaveLength(16);
  });

  it("does not offer uploads without an attachments directory", async () => {
    expect(names(await listTools({ attachmentDirectory: undefined }))).toEqual(
      ALL_TOOLS.filter((name) => name !== "upload_attachment")
    );
  });

  it("annotates every tool", async () => {
    const tools = await listTools({});
    for (const { name, annotations } of tools) {
      expect(annotations?.readOnlyHint, name).toBe(READ_TOOLS.includes(name));
      if (!READ_TOOLS.includes(name)) {
        expect(annotations?.destructiveHint, name).toBe(DESTRUCTIVE_TOOLS.includes(name));
      }
    }
  });
});
