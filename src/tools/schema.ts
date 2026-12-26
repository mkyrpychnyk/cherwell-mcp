import { z } from "zod";
import { SCHEMA_PAGE_INSTRUCTIONS, SCHEMA_QUESTION_INSTRUCTIONS } from "../schema-instructions.js";
import { loadSchemaMap, OBJECT_KINDS, saveSchemaMap } from "../schema-map.js";
import { schemaDiagram } from "../schema-mermaid.js";
import { businessObject, fail, ok, type ToolContext } from "./shared.js";

export function registerSchemaTools({ server, api, options: { schemaMaps } }: ToolContext): void {
  if (!schemaMaps) {
    return;
  }

  server.registerTool(
    "get_schema_map",
    {
      description:
        "Describe the Cherwell data model for analysis or migration: fields with types, sizes and required " +
        "flags, relationships and One-Step Actions of each object. Reads definitions only, no records. Choose the format " +
        "by need: html saves a ready-made interactive page for the user; json saves the full schema as a file you search " +
        "to answer questions about the data model (reuse the file unless the schema may have changed); data returns a " +
        "Mermaid diagram, the same file and instructions for building a custom page.",
      // Writes a new local file but changes nothing in Cherwell.
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
      inputSchema: z.object({
        businessObjects: z
          .array(businessObject)
          .min(1)
          .optional()
          .describe("Only these objects. Omit to include every object of the given kinds."),
        kinds: z
          .array(z.enum(OBJECT_KINDS))
          .min(1)
          .optional()
          .describe("Kinds to include when businessObjects is omitted. Defaults to all three."),
        format: z
          .enum(["data", "html", "json"])
          .default("data")
          .describe("html: standard page. json: searchable file for questions. data: diagram and custom page."),
      }),
    },
    async ({ businessObjects, kinds, format }) => {
      try {
        const map = await loadSchemaMap(api, schemaMaps.host, { businessObjects, kinds });
        if (map.objects.length === 0) {
          const reasons = map.failed.map((item) => `${item.businessObject}: ${item.error}`).join("; ");
          throw new Error(`No schema could be read, so no file was created. ${reasons}`);
        }

        const summary = {
          objects: map.objects.length,
          fields: map.objects.reduce((total, object) => total + object.fields.length, 0),
          relationships: map.objects.reduce((total, object) => total + object.relationships.length, 0),
          oneSteps: map.objects.reduce((total, object) => total + object.oneSteps.length, 0),
          oneStepsUnreadable: map.objects.filter((object) => object.oneStepsError !== undefined).length,
          failed: map.failed,
        };
        if (format === "html") {
          return ok({ page: await saveSchemaMap(schemaMaps.directory, map, "html"), ...summary });
        }
        const dataFile = await saveSchemaMap(schemaMaps.directory, map, "json");
        if (format === "json") {
          return {
            content: [
              ...ok({ dataFile, ...summary }).content,
              { type: "text" as const, text: SCHEMA_QUESTION_INSTRUCTIONS },
            ],
          };
        }
        const { mermaid, omitted } = schemaDiagram(map, businessObjects !== undefined);
        return {
          content: [
            ...ok({ dataFile, ...summary, omittedFromDiagram: omitted }).content,
            { type: "text" as const, text: mermaid },
            { type: "text" as const, text: SCHEMA_PAGE_INSTRUCTIONS },
          ],
        };
      } catch (error) {
        return fail(error);
      }
    }
  );
}
