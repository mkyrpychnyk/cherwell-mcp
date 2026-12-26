import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectTools, type Harness } from "./helpers/mcp-harness.js";
import { FetchMock } from "./helpers/mock-fetch.js";

const ID = "6dd53665c0c24cab86870a21cf6434ae";
const item = (searchName: string, searchId: string, scope = "Global", scopeOwner: string | null = "None") => ({
  searchName,
  searchId,
  scope,
  scopeOwner,
});
const tree = {
  root: {
    folderName: null,
    childItems: [item("All Incidents", "s1")],
    childFolders: [
      {
        folderName: "Service Desk",
        childItems: [item("Open", "s2", "Global", null)],
        childFolders: [{ folderName: "Mine", childItems: [item("open", "s3", "User", "u1")], childFolders: null }],
      },
    ],
  },
};

describe("saved searches", () => {
  let fetchMock: FetchMock;
  let mcp: Harness;

  beforeEach(async () => {
    fetchMock = new FetchMock().install();
    fetchMock.queueToken().queueJson(tree);
    mcp = await connectTools();
  });

  afterEach(async () => {
    await mcp.close();
    vi.unstubAllGlobals();
  });

  const lastBody = () => JSON.parse(fetchMock.last().body!);

  it("flattens nested folders and filters by name", async () => {
    expect(await mcp.json("list_saved_searches", { businessObject: ID, nameContains: "OPEN" })).toEqual([
      { name: "Open", searchId: "s2", scope: "Global", scopeOwner: "None", folder: "Service Desk" },
      { name: "open", searchId: "s3", scope: "User", scopeOwner: "u1", folder: "Service Desk / Mine" },
    ]);
    expect(fetchMock.last().url).toContain(`api/V1/getsearchitems/association/${ID}`);
  });

  it("runs a search by case-insensitive name and returns a compact page", async () => {
    fetchMock.queueJson({
      totalRows: 1,
      hasPrompts: false,
      businessObjects: [
        {
          busObId: ID,
          busObPublicId: "1",
          busObRecId: "r",
          fields: [
            { fieldId: "a", name: "Status", value: "New" },
            { fieldId: "b", name: "Owner", value: "Ann" },
          ],
        },
      ],
    });
    const result = await mcp.json("run_saved_search", {
      businessObject: ID,
      search: "all incidents",
      fields: ["Status"],
      pageNumber: 2,
    });
    expect(result).toMatchObject({ search: "All Incidents", totalRows: 1 });
    expect(result.businessObjects[0].fields).toEqual({ Status: "New" });
    expect(lastBody()).toEqual({
      busObId: ID,
      association: ID,
      scope: "Global",
      scopeOwner: "None",
      searchId: "s1",
      pageNumber: 2,
      pageSize: 50,
    });
  });

  it("does not run anything when the name is ambiguous", async () => {
    const result = await mcp.call("run_saved_search", { businessObject: ID, search: "Open" });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/Several saved searches.*s2.*s3/s);
    expect(fetchMock.requests).toHaveLength(2);
  });

  it.each([{ search: "Open", scope: "user" }, { search: "s3" }])("disambiguates with %j", async (args) => {
    fetchMock.queueJson({ totalRows: 0, businessObjects: [] });
    await mcp.json("run_saved_search", { businessObject: ID, ...args });
    expect(lastBody()).toMatchObject({ searchId: "s3", scope: "User", scopeOwner: "u1" });
  });

  it("suggests similar names when nothing matches", async () => {
    const result = await mcp.call("run_saved_search", { businessObject: ID, search: "incidents" });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Similar: "All Incidents"');
  });

  it("returns prompts, then sends the answers", async () => {
    fetchMock.queueJson({
      hasPrompts: true,
      totalRows: 0,
      prompts: [{ promptId: "p1", text: "Which team?", promptType: "Text", required: true, values: ["A", "B"] }],
    });
    const args = { businessObject: ID, search: "s1" };
    expect(await mcp.json("run_saved_search", args)).toEqual({
      needsPromptValues: true,
      prompts: [{ promptId: "p1", text: "Which team?", type: "Text", required: true, values: ["A", "B"] }],
    });

    fetchMock.queueJson(tree).queueJson({ hasPrompts: true, totalRows: 3, businessObjects: [] });
    const promptValues = [{ promptId: "p1", value: "A" }];
    expect(await mcp.json("run_saved_search", { ...args, promptValues })).toMatchObject({ totalRows: 3 });
    expect(lastBody().promptValues).toEqual(promptValues);
  });
});
