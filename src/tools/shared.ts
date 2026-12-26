import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { CherwellApi } from "../api.js";
import type { AttachmentDirectory } from "../attachment-files.js";
import type { ProfileStore } from "../profiles.js";

export interface ToolOptions {
  /** Skip registration of every tool that modifies Cherwell. */
  readOnly?: boolean;
  /** Saved field sets; profile tools and automatic field selection are off without it. */
  profiles?: ProfileStore;
  /** Without it, uploads are off and only inline-able attachments can be fetched. */
  attachmentDirectory?: AttachmentDirectory;
  /** Where schema pages are saved and the host name they show. */
  schemaMaps?: { directory: string; host: string };
}

export interface ToolContext {
  server: McpServer;
  api: CherwellApi;
  options: ToolOptions;
}

/** Hints for MCP clients; actual enforcement is ToolOptions.readOnly. */
export const READ = { readOnlyHint: true, openWorldHint: true } as const;
export const ADDITIVE = { readOnlyHint: false, destructiveHint: false, openWorldHint: true } as const;
export const DESTRUCTIVE = { readOnlyHint: false, destructiveHint: true, openWorldHint: true } as const;

export const businessObject = z
  .string()
  .min(1)
  .describe('Business object name (e.g. "Incident") or its 32-character busObId.');

export const recId = z.string().min(1).describe("Internal record ID (busObRecId) of the record.");

export const publicId = z.string().min(1).describe("Public ID of the record (e.g. incident number).");

export const raw = z
  .boolean()
  .default(false)
  .describe(
    "Return the untouched Cherwell response instead of the compact form. Verbose — a single record can exceed 100 KB."
  );

export function ok(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

export function fail(error: unknown) {
  return {
    content: [{ type: "text" as const, text: error instanceof Error ? error.message : String(error) }],
    isError: true,
  };
}
