import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectTools, type Harness } from "./helpers/mcp-harness.js";
import { FetchMock } from "./helpers/mock-fetch.js";

const INCIDENT = "6dd53665c0c24cab86870a21cf6434ae";
const PROBLEM = "9344be93d5b7b4c50cd68e4d6d8ab9b2";

const hit = (id: number, overrides: Record<string, unknown> = {}) => ({
  busObId: INCIDENT,
  busObRecId: `rec-${id}`,
  publicId: String(id),
  title: `Incident ${id}`,
  subTitle: "New",
  text: "VPN is down",
  galleryImage: "[PlugIn]Images;Images.Common.x.ico",
  links: [],
  ...overrides,
});

describe("quick_search", () => {
  let fetchMock: FetchMock;
  let mcp: Harness;

  beforeEach(async () => {
    fetchMock = new FetchMock().install();
    fetchMock.queueToken();
    mcp = await connectTools();
  });

  afterEach(async () => {
    await mcp.close();
    vi.unstubAllGlobals();
  });

  const lastBody = () => JSON.parse(fetchMock.last().body!);

  it("returns compact groups, trims long ones and says how many were found", async () => {
    fetchMock.queueJson({
      title: "Results",
      groups: [
        { title: "Incident", targetId: INCIDENT, simpleResultsListItems: [hit(1), hit(2), hit(3)] },
        { title: "Problem", targetId: PROBLEM, simpleResultsListItems: null },
      ],
    });
    const result = await mcp.json("quick_search", { text: " VPN ", limitPerObject: 2 });
    expect(result).toEqual([
      {
        businessObject: "Incident",
        busObId: INCIDENT,
        found: 3,
        shown: 2,
        items: [1, 2].map((id) => ({
          publicId: String(id),
          busObRecId: `rec-${id}`,
          title: `Incident ${id}`,
          subTitle: "New",
          text: "VPN is down",
        })),
      },
    ]);
    expect(fetchMock.last().url).toContain("api/V1/getquicksearchresults");
  });

  it("omits busObIds to search every configured object", async () => {
    fetchMock.queueJson({ groups: [] });
    expect(await mcp.json("quick_search", { text: "vpn" })).toEqual([]);
    expect(lastBody()).toEqual({ searchText: "vpn" });
  });

  it("resolves object names to IDs", async () => {
    fetchMock.queueJson([{ busObId: PROBLEM, name: "Problem" }]).queueJson({ groups: null });
    await mcp.json("quick_search", { text: "vpn", businessObjects: [INCIDENT, "Problem"] });
    expect(lastBody().busObIds).toEqual([INCIDENT, PROBLEM]);
  });

  it("does not search when one of the objects is unknown", async () => {
    fetchMock.queueJson([]);
    const result = await mcp.call("quick_search", { text: "vpn", businessObjects: ["Nope"] });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('"Nope" was not found');
    expect(fetchMock.requests).toHaveLength(2);
  });

  it("shortens long snippets", async () => {
    fetchMock.queueJson({
      groups: [{ title: "Incident", targetId: INCIDENT, simpleResultsListItems: [hit(1, { text: "x".repeat(5000) })] }],
    });
    const [group] = await mcp.json("quick_search", { text: "x" });
    expect(group.items[0].text).toBe(`${"x".repeat(300)}…`);
  });

  it.each([{ text: "   " }, { text: "vpn", businessObjects: [] }])("rejects %j before any request", async (args) => {
    expect((await mcp.call("quick_search", args)).isError).toBe(true);
    expect(fetchMock.requests).toHaveLength(0);
  });

  it("returns the untouched response on raw", async () => {
    const response = { title: "Results", groups: [{ title: "Incident", simpleResultsListItems: [hit(1)] }] };
    fetchMock.queueJson(response);
    expect(await mcp.json("quick_search", { text: "vpn", raw: true })).toEqual(response);
  });
});
