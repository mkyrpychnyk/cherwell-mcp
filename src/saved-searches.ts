import type { SearchResult } from "./api.js";
import type { CherwellClient } from "./client.js";
import { CherwellApiError } from "./errors.js";

export interface SearchFolder {
  folderName?: string | null;
  childFolders?: SearchFolder[] | null;
  childItems?: SearchItem[] | null;
}

interface SearchItem {
  searchId: string;
  searchName: string;
  scope: string;
  scopeOwner?: string | null;
}

export interface SearchTree {
  root?: SearchFolder | null;
}

export interface SavedSearch {
  name: string;
  searchId: string;
  scope: string;
  scopeOwner: string;
  folder: string;
}

export interface SearchPrompt {
  promptId: string;
  text?: string;
  promptType?: string;
  required?: boolean;
  default?: string | null;
  values?: string[] | null;
}

export interface SavedSearchResult extends SearchResult {
  hasPrompts?: boolean;
  prompts?: SearchPrompt[] | null;
}

export interface PromptValue {
  promptId: string;
  value: string;
}

const MAX_SUGGESTIONS = 15;

/** Searches that users stored in Cherwell, addressed by name instead of scope + owner + ID. */
export class SavedSearches {
  constructor(private readonly client: CherwellClient) {}

  async getTree(busObId: string): Promise<SearchTree> {
    return this.client.request<SearchTree>(`api/V1/getsearchitems/association/${encodeURIComponent(busObId)}`);
  }

  async list(busObId: string): Promise<SavedSearch[]> {
    return flattenSearchTree(await this.getTree(busObId));
  }

  /** Finds exactly one saved search by ID or case-insensitive name; never guesses between several. */
  async resolve(
    busObId: string,
    nameOrId: string,
    filter: { scope?: string; scopeOwner?: string } = {}
  ): Promise<SavedSearch> {
    const available = (await this.list(busObId)).filter(
      (item) =>
        (!filter.scope || same(item.scope, filter.scope)) &&
        (!filter.scopeOwner || same(item.scopeOwner, filter.scopeOwner))
    );

    const byId = available.filter((item) => same(item.searchId, nameOrId));
    const matches = byId.length > 0 ? byId : available.filter((item) => same(item.name, nameOrId));
    if (matches.length === 1) {
      return matches[0];
    }
    if (matches.length > 1) {
      throw new CherwellApiError(
        `Several saved searches match "${nameOrId}". Nothing was run; repeat with the searchId or a scope: ` +
          JSON.stringify(matches.slice(0, MAX_SUGGESTIONS))
      );
    }

    const needle = normalize(nameOrId);
    const similar = available.filter((item) => normalize(item.name).includes(needle)).slice(0, MAX_SUGGESTIONS);
    throw new CherwellApiError(
      `Saved search "${nameOrId}" was not found. ` +
        (similar.length > 0
          ? `Similar: ${similar.map((item) => `"${item.name}"`).join(", ")}.`
          : "Use list_saved_searches to see what is available.")
    );
  }

  async run(
    busObId: string,
    search: SavedSearch,
    options: { promptValues?: PromptValue[]; pageNumber: number; pageSize: number }
  ): Promise<SavedSearchResult> {
    return this.client.request<SavedSearchResult>("api/V1/getsearchresults", {
      method: "POST",
      body: {
        busObId,
        association: busObId,
        scope: search.scope,
        scopeOwner: search.scopeOwner,
        searchId: search.searchId,
        ...(options.promptValues?.length ? { promptValues: options.promptValues } : {}),
        pageNumber: options.pageNumber,
        pageSize: options.pageSize,
      },
    });
  }
}

export function flattenSearchTree(tree: SearchTree): SavedSearch[] {
  const found: SavedSearch[] = [];
  const visit = (folder: SearchFolder, path: string[]) => {
    for (const item of folder.childItems ?? []) {
      found.push({
        name: item.searchName,
        searchId: item.searchId,
        scope: item.scope,
        scopeOwner: item.scopeOwner || "None",
        folder: path.join(" / "),
      });
    }
    for (const child of folder.childFolders ?? []) {
      visit(child, child.folderName ? [...path, child.folderName] : path);
    }
  };
  if (tree.root) {
    visit(tree.root, []);
  }
  return found;
}

function normalize(text: string): string {
  return text.trim().toLowerCase();
}

function same(a: string, b: string): boolean {
  return normalize(a) === normalize(b);
}
