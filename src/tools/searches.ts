import { z } from "zod";
import { compactQuickSearch, compactSearchResult } from "../format.js";
import { flattenSearchTree } from "../saved-searches.js";
import { businessObject, fail, ok, raw, READ, type ToolContext } from "./shared.js";

export function registerSearchTools({ server, api }: ToolContext): void {
  server.registerTool(
    "quick_search",
    {
      description:
        "Full-text search for words across several business objects at once, like the Quick Search box in " +
        "Cherwell. Use it when you do not know the object or field; use search_business_objects to filter by " +
        "field values. Returns short cards per object; open a record with get_business_object. If found is " +
        "greater than shown, narrow the text or raise limitPerObject.",
      annotations: READ,
      inputSchema: z.object({
        text: z.string().trim().min(1).describe('Words to look for, e.g. "VPN update".'),
        businessObjects: z
          .array(businessObject)
          .min(1)
          .optional()
          .describe("Objects to search. Omit to search every object configured for Quick Search."),
        limitPerObject: z.number().int().min(1).max(100).default(10),
        raw,
      }),
    },
    async ({ text, businessObjects, limitPerObject, raw: rawOutput }) => {
      try {
        const busObIds =
          businessObjects && (await Promise.all(businessObjects.map((name) => api.resolveBusObId(name))));
        const result = await api.quickSearch(text, busObIds);
        return ok(rawOutput ? result : compactQuickSearch(result, limitPerObject));
      } catch (error) {
        return fail(error);
      }
    }
  );

  server.registerTool(
    "list_saved_searches",
    {
      description:
        "List searches that users saved in Cherwell for a business object, with their scope and folder. " +
        "Use nameContains to narrow the list.",
      annotations: READ,
      inputSchema: z.object({
        businessObject,
        nameContains: z.string().optional().describe("Case-insensitive part of the search name."),
        raw,
      }),
    },
    async ({ businessObject: busOb, nameContains, raw: rawOutput }) => {
      try {
        const tree = await api.savedSearches.getTree(await api.resolveBusObId(busOb));
        if (rawOutput) {
          return ok(tree);
        }
        const needle = nameContains?.trim().toLowerCase() ?? "";
        return ok(flattenSearchTree(tree).filter((search) => search.name.toLowerCase().includes(needle)));
      } catch (error) {
        return fail(error);
      }
    }
  );

  server.registerTool(
    "run_saved_search",
    {
      description:
        "Run a search saved in Cherwell by its name or searchId and return one page of results with the columns " +
        "the search defines. If several searches share the name, nothing runs and the candidates are returned. " +
        "If the result has needsPromptValues, ask the user for those values and call again with promptValues.",
      annotations: READ,
      inputSchema: z.object({
        businessObject,
        search: z.string().min(1).describe('Saved search name (e.g. "My Open Incidents") or searchId.'),
        scope: z.string().optional().describe('Only for ambiguous names, e.g. "User", "Team" or "Global".'),
        scopeOwner: z.string().optional().describe("Only for ambiguous names: owner ID within the scope."),
        promptValues: z
          .array(z.object({ promptId: z.string().min(1), value: z.string() }))
          .optional()
          .describe("Answers to the prompts returned by a previous call."),
        fields: z
          .array(z.string())
          .optional()
          .describe("Keep only these of the search's own columns. It cannot add other columns."),
        pageNumber: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(1).max(500).default(50),
        raw,
      }),
    },
    async ({
      businessObject: busOb,
      search,
      scope,
      scopeOwner,
      promptValues,
      fields,
      pageNumber,
      pageSize,
      raw: rawOutput,
    }) => {
      try {
        const busObId = await api.resolveBusObId(busOb);
        const savedSearch = await api.savedSearches.resolve(busObId, search, { scope, scopeOwner });
        const result = await api.savedSearches.run(busObId, savedSearch, { promptValues, pageNumber, pageSize });
        if (rawOutput) {
          return ok(result);
        }
        if (result.hasPrompts && !promptValues?.length) {
          return ok({
            needsPromptValues: true,
            prompts: (result.prompts ?? []).map((prompt) => ({
              promptId: prompt.promptId,
              text: prompt.text,
              type: prompt.promptType,
              required: prompt.required,
              default: prompt.default ?? undefined,
              values: prompt.values ?? undefined,
            })),
          });
        }
        return ok({ search: savedSearch.name, ...compactSearchResult(result, fields) });
      } catch (error) {
        return fail(error);
      }
    }
  );
}
