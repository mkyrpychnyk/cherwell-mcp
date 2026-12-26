import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CherwellApi } from "../src/api.js";
import { formatCardinality, loadSchemaMap, type MapObject, type SchemaMap } from "../src/schema-map.js";
import { schemaDiagram } from "../src/schema-mermaid.js";
import { renderSchemaPage } from "../src/schema-page.js";
import { connectTools, type Harness } from "./helpers/mcp-harness.js";
import { FetchMock } from "./helpers/mock-fetch.js";

const INCIDENT = "6dd53665c0c24cab86870a21cf6434ae";
const PROBLEM = "9344be93d5b7b4c50cd68e4d6d8ab9b2";
const TASK = "9355d5ed41e384ff345b014b6cb1c6e7";

const all = [
  { busObId: INCIDENT, name: "Incident", displayName: "Incident", major: true },
  { busObId: PROBLEM, name: "Problem", displayName: "Problem", major: true },
  { busObId: "a".repeat(32), name: "Tasks", group: true, groupSummaries: [{ busObId: TASK, name: "WorkTask", displayName: "Work Task", supporting: true }] },
];
const incident = {
  busObId: INCIDENT,
  name: "Incident",
  fieldDefinitions: [
    { name: "Status", displayName: "Status", type: "Text", maximumSize: "30", required: true },
    { name: "Cost", category: "Finance", details: "Validated from X", type: "Number", wholeDigits: 8, decimalDigits: 2, maximumSize: "0", calculated: true, autoFill: true, readOnly: true },
  ],
  relationships: [
    { relationshipId: "r1", displayName: "Incident has Tasks", cardinality: "OneToMany", target: "WorkTask" },
    { relationshipId: "r2", displayName: "Incident links Problem", cardinality: "ManyToOne", target: PROBLEM.toUpperCase() },
    { relationshipId: "r3", displayName: "Mystery", target: "Gone" },
  ],
};
const problem = { busObId: PROBLEM, name: "Problem", fieldDefinitions: null, relationships: null };

function pageData(html: string): SchemaMap {
  return JSON.parse(/id="data">(.*?)<\/script>/s.exec(html)![1]);
}

describe("get_schema_map", () => {
  let base: string;
  let directory: string;
  let fetchMock: FetchMock;
  let mcp: Harness;

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "cherwell-schema-"));
    directory = join(base, "schemas");
    fetchMock = new FetchMock().install();
    fetchMock.queueToken().queueJson(all);
    mcp = await connectTools({ schemaMaps: { directory, host: "csm.example.com:8443" } });
  });

  afterEach(async () => {
    await mcp.close();
    vi.unstubAllGlobals();
    await rm(base, { recursive: true, force: true });
  });

  it("maps the requested kinds and resolves relationship targets given by name or ID", async () => {
    fetchMock.queueJson(incident).queueJson(problem);
    const result = await mcp.json("get_schema_map", { kinds: ["major"], format: "html" });
    expect(result).toMatchObject({ objects: 2, fields: 2, relationships: 3, failed: [] });
    expect(result.page).toMatch(/csm\.example\.com_8443-\d{4}-\d\d-\d\d-\d{6}\.html$/);
    expect(fetchMock.requests.some(({ url }) => url.endsWith(`busobid/${INCIDENT}?includerelationships=true`))).toBe(true);

    const [first] = pageData(await readFile(result.page, "utf8")).objects;
    expect(first.fields).toEqual([
      { name: "Cost", displayName: "", description: "", category: "Finance", details: "Validated from X", type: "Number", size: "8.2", required: false, readOnly: true, calculated: true, autoFill: true, validated: false },
      { name: "Status", displayName: "Status", description: "", category: "", details: "", type: "Text", size: "30", required: true, readOnly: false, calculated: false, autoFill: false, validated: false },
    ]);
    expect(first.relationships.map(({ target, targetName }) => [target, targetName])).toEqual([
      [TASK, "Work Task"],
      [PROBLEM, "Problem"],
      ["Gone", "Gone"],
    ]);
  });

  it("includes supporting objects by default, even inside groups, and records the kind", async () => {
    fetchMock
      .queueJson(incident)
      .queueJson(problem)
      .queueJson({ busObId: TASK, name: "WorkTask", fieldDefinitions: [], relationships: [] });
    const { page } = await mcp.json("get_schema_map", { format: "html" });
    expect(pageData(await readFile(page, "utf8")).objects.map(({ name, kind }) => [name, kind])).toEqual([
      ["Incident", "major"],
      ["Problem", "major"],
      ["Work Task", "supporting"],
    ]);
  });

  it("returns a diagram, a data file and instructions by default", async () => {
    fetchMock.queueJson(incident);
    const { content } = await mcp.call("get_schema_map", { businessObjects: [INCIDENT] });
    const { dataFile, objects } = JSON.parse(content[0].text);
    expect(objects).toBe(1);
    expect(JSON.parse(await readFile(dataFile, "utf8")).objects[0].name).toBe("Incident");
    expect(content[1].text).toMatch(/^erDiagram\n/);
    expect(content[2].text).toContain("never copy dataFile into the page or the conversation");
    expect(content[2].text).not.toContain("QUESTIONS");
    expect(content[2].text).toContain("BUILD");
  });

  it("links group members to their leader and gives them its kind", async () => {
    const mcpApi = {
      getSummaries: async () => [
        { busObId: "CI", name: "CI", major: true, group: true, groupSummaries: [{ busObId: "CI", name: "CI" }, { busObId: "PC", name: "PC" }] },
        { busObId: "PC", name: "PC" },
      ],
      resolveBusObId: async (id: string) => id,
      getSchema: async (id: string) => ({ busObId: id, name: id }),
      getOneSteps: async () => [],
    } as unknown as CherwellApi;
    const { objects } = await loadSchemaMap(mcpApi, "h");
    expect(objects.map(({ id, kind, parent }) => [id, kind, parent])).toEqual([
      ["ci", "major", undefined],
      ["pc", "major", "ci"],
    ]);
  });

  it("returns only what each format is for", async () => {
    fetchMock.queueJson(incident);
    const html = (await mcp.call("get_schema_map", { businessObjects: [INCIDENT], format: "html" })).content;
    expect(html).toHaveLength(1);
    expect(JSON.parse(html[0].text)).not.toHaveProperty("dataFile");
    expect(await readdir(directory)).toEqual([expect.stringMatching(/\.html$/)]);

    fetchMock.queueJson(all).queueJson(incident);
    const json = (await mcp.call("get_schema_map", { businessObjects: [INCIDENT], format: "json" })).content;
    expect(json).toHaveLength(2);
    const { dataFile } = JSON.parse(json[0].text);
    expect(JSON.parse(await readFile(dataFile, "utf8")).objects[0].name).toBe("Incident");
    expect(json[1].text).toContain("Answer questions about objects");
    expect(json[1].text).not.toContain("BUILD");
  });

  it("lists One-Steps with their folder and tells a failed read from an empty list", async () => {
    fetchMock.queueJson(incident).queueJson({
      root: {
        name: "Root",
        childItems: [{ name: "Resolve", displayName: "Resolve Incident", scope: "Global", scopeOwner: "someone" }, null],
        childFolders: [{ name: "Email", childItems: [{ name: "Notify", description: "Mail", scope: "Team" }], childFolders: [null] }],
      },
    });
    const read = async () => {
      const { page, ...summary } = await mcp.json("get_schema_map", { businessObjects: [INCIDENT], format: "html" });
      return { summary, object: pageData(await readFile(page, "utf8")).objects[0] };
    };
    const first = await read();
    expect(first.summary).toMatchObject({ oneSteps: 2, oneStepsUnreadable: 0 });
    expect(first.object.oneSteps).toEqual([
      { name: "Notify", description: "Mail", scope: "Team", folder: "Email" },
      { name: "Resolve Incident", description: "", scope: "Global", folder: "" },
    ]);
    expect(fetchMock.last().url).toContain(`getonestepactions/association/${INCIDENT}`);

    fetchMock.queueJson(all).queueJson(incident).queueText("forbidden", 403);
    const second = await read();
    expect(second.summary).toMatchObject({ objects: 1, failed: [], oneStepsUnreadable: 1 });
    expect(second.object).toMatchObject({ oneSteps: [], oneStepsError: expect.stringContaining("403") });
  });

  it("reports objects it could not read and maps the rest", async () => {
    fetchMock.queueJson(incident).queueText("forbidden", 403);
    const result = await mcp.json("get_schema_map", { businessObjects: [INCIDENT, PROBLEM] });
    expect(result.objects).toBe(1);
    expect(result.failed).toEqual([{ businessObject: "Problem", error: expect.stringContaining("403") }]);
  });

  it("creates no page when nothing could be read", async () => {
    fetchMock.queueText("forbidden", 403);
    const result = await mcp.call("get_schema_map", { businessObjects: [INCIDENT] });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("no file was created");
    expect(await readdir(base)).toEqual([]);
  });
});

describe("renderSchemaPage", () => {
  const hostile = '</script><script>alert(1)</script><img src=x onerror="alert(2)">';
  const map: SchemaMap = {
    host: hostile,
    generatedAt: "2026-12-26T10:00:00.000Z",
    objects: [{ id: "x", kind: "major", name: hostile, fields: [], relationships: [] }],
    failed: [{ businessObject: hostile, error: hostile }],
  };
  const html = renderSchemaPage(map);

  it("keeps hostile schema text as data", () => {
    expect(html).not.toContain("<img");
    expect(html.match(/<script/g)).toHaveLength(2);
    expect(pageData(html)).toEqual(map);
  });

  it("is self-contained and blocks network access", () => {
    expect(html).toContain("default-src 'none'");
    expect(html).not.toMatch(/(?:src|href)=["']?https?:/);
  });

  it("contains valid browser code that never writes markup", () => {
    const script = /<script>(.*)<\/script>/s.exec(html)![1];
    expect(() => new Function(script)).not.toThrow();
    expect(script).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
  });
});

describe("formatCardinality", () => {
  it.each([
    ["OneToOne", "1 → 1"],
    ["OneToMany", "1 → N"],
    ["many-to-one", "N → 1"],
    ["Many to Many", "N → N"],
    ["1:N", "1 → N"],
    ["Owns", "Owns"],
    ["", ""],
  ])("turns %j into %j", (reported, expected) => {
    expect(formatCardinality(reported)).toBe(expected);
  });
});

describe("schemaDiagram", () => {
  const field = (name: string, required = false) => ({
    name, displayName: "", description: "", category: "", details: "", type: "Text", size: "", required, readOnly: false, calculated: false, autoFill: false, validated: false,
  });
  const link = (target: string, targetName: string, cardinality: string, targetKind: MapObject["kind"] = "major") => ({
    name: "r", description: "", cardinality, target, targetName, targetKind,
  });
  const object = (id: string, name: string, overrides: Partial<MapObject> = {}): MapObject => ({
    id, name, kind: "major", fields: [], relationships: [], oneSteps: [], ...overrides,
  });
  const mapOf = (...objects: MapObject[]): SchemaMap => ({ host: "h", generatedAt: "", objects, failed: [] });

  it("draws selected objects with required fields first and names what it left out", () => {
    const incident = object("i", 'Incident "X"', {
      fields: [field("Zip Code"), field("2ndLine", true)],
      relationships: [link("t", "Task", "1 → N"), link("i", 'Incident "X"', "1 → 1"), link("s", "Status", "N → 1", "lookup")],
    });
    expect(schemaDiagram(mapOf(incident), true)).toEqual({
      mermaid: [
        "erDiagram",
        "  Incident_X[\"Incident 'X'\"] {",
        '    Text x_2ndLine "required"',
        "    Text Zip_Code",
        "  }",
        '  Task["Task"]',
        '  Incident_X ||--o{ Task : "1 → N"',
        '  Incident_X ||--|| Incident_X : "1 → 1"',
      ].join("\n"),
      omitted: ["1 linked lookup objects"],
    });
  });

  it("limits a whole-system diagram to major objects and drops fields when there are many", () => {
    const fields = Array.from({ length: 301 }, (_, index) => field(`F${index}`));
    const { mermaid, omitted } = schemaDiagram(
      mapOf(object("a", "A", { fields, relationships: [link("n", "Note", "1 → N", "supporting")] }), object("n", "Note", { kind: "supporting" })),
      false
    );
    expect(mermaid).toBe('erDiagram\n  A["A"]');
    expect(omitted).toEqual(["1 supporting and lookup objects", expect.stringContaining("fields")]);
  });

  it("removes characters that Mermaid cannot parse from labels", () => {
    const { mermaid } = schemaDiagram(
      mapOf(object("a", 'Bad "name"; %% <b> [x]', { relationships: [link("a", "Bad", "weird; {x}")] }), object("b", "Звернення")),
      false
    );
    expect(mermaid).toContain(`Bad_name_b_x["Bad 'name' b x"]`);
    expect(mermaid).toContain(': "weird x"');
    expect(mermaid).toContain('["Звернення"]');
  });

  it("does not use Mermaid keywords as identifiers", () => {
    const { mermaid } = schemaDiagram(mapOf(object("a", "Class", { fields: [field("PK")] }), object("b", "End User")), false);
    expect(mermaid).toContain('x_Class["Class"] {\n    Text x_PK');
    expect(mermaid).toContain('End_User["End User"]');
  });

  it("keeps similarly named objects apart and does not guess unknown cardinality", () => {
    const { mermaid } = schemaDiagram(
      mapOf(object("a", "Work Item", { relationships: [link("b", "Work-Item", "Owns")] }), object("b", "Work-Item")),
      false
    );
    expect(mermaid).toContain('Work_Item }o..o{ Work_Item_2 : "Owns"');
  });
});
