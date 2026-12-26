import { z } from "zod";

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
