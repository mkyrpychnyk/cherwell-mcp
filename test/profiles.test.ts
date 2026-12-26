import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProfileStore } from "../src/profiles.js";
import { connectTools, type Harness } from "./helpers/mcp-harness.js";
import { FetchMock } from "./helpers/mock-fetch.js";

const ID = "6dd53665c0c24cab86870a21cf6434ae";
const field = (name: string, displayName = name, value = "") => ({
  fieldId: `FI:${name}`,
  name,
  displayName,
  value,
  dirty: false,
});
const template = { fields: [field("Status", "Incident Status"), field("Description"), field("Source")] };
const record = {
  busObId: ID,
  busObPublicId: "1",
  busObRecId: "rec-1",
  fields: [field("Status", "Incident Status", "New"), field("Description", "Description", "Down"), field("Source")],
};

let dir: string;
let file: string;
let store: ProfileStore;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "cherwell-profiles-"));
  file = join(dir, "nested", "profiles.json");
  store = new ProfileStore(file, "https://csm.example.com");
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("ProfileStore", () => {
  it("returns nothing when the file does not exist", async () => {
    expect(await store.list()).toEqual({});
  });

  it("replaces only the sections in the patch", async () => {
    await store.save(ID, "Incident", { read: ["Status"], notes: "keep me" });
    await store.save(ID, "Incident", { read: ["Description"] });
    expect(await store.get(ID.toUpperCase())).toEqual({ name: "Incident", read: ["Description"], notes: "keep me" });
    expect(await readdir(join(dir, "nested"))).toEqual(["profiles.json"]);
  });

  it("keeps hosts apart", async () => {
    await store.save(ID, "Incident", { read: ["Status"] });
    const other = new ProfileStore(file, "https://test.example.com");
    expect(await other.get(ID)).toBeUndefined();
    await other.save(ID, "Incident", { read: ["Source"] });
    expect((await store.get(ID))?.read).toEqual(["Status"]);
  });

  it("does not lose concurrent updates", async () => {
    await Promise.all(["a", "b", "c", "d"].map((id) => store.save(id, id, { notes: id })));
    expect(Object.keys(await store.list()).sort()).toEqual(["a", "b", "c", "d"]);
  });

  it("reports a broken file and leaves it untouched", async () => {
    const broken = join(dir, "broken.json");
    await writeFile(broken, "{ not json");
    const brokenStore = new ProfileStore(broken, "https://csm.example.com");
    await expect(brokenStore.save(ID, "Incident", { notes: "x" })).rejects.toThrow(/broken\.json is not valid/);
    expect(await readFile(broken, "utf8")).toBe("{ not json");
  });

  it("deletes a profile and reports whether it existed", async () => {
    await store.save(ID, "Incident", { notes: "x" });
    expect(await store.delete(ID)).toBe(true);
    expect(await store.delete(ID)).toBe(false);
  });
});

describe("profile-aware tools", () => {
  let fetchMock: FetchMock;
  let mcp: Harness;

  beforeEach(async () => {
    fetchMock = new FetchMock().install();
    mcp = await connectTools({ profiles: store });
  });

  afterEach(async () => {
    await mcp.close();
    vi.unstubAllGlobals();
  });

  it("saves canonical field names and lists the profile", async () => {
    fetchMock.queueToken().queueJson(template);
    await mcp.json("save_object_profile", {
      businessObject: ID,
      read: ["incident status"],
      create: { defaults: { source: "Chat" } },
    });
    expect(await mcp.json("list_object_profiles")).toEqual([
      { busObId: ID, name: ID, read: ["Status"], create: { defaults: { Source: "Chat" } } },
    ]);
  });

  it("rejects an unknown field without writing the file", async () => {
    fetchMock.queueToken().queueJson(template);
    const result = await mcp.call("save_object_profile", { businessObject: ID, read: ["Statsu"] });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('"Statsu" was not found');
    expect(await store.list()).toEqual({});
  });

  it("applies the read profile to get_business_object", async () => {
    await store.save(ID, "Incident", { read: ["Status"] });
    fetchMock.queueToken().queueJson(record).queueJson(template);
    const result = await mcp.json("get_business_object", { businessObject: ID, recId: "rec-1" });
    expect(result).toMatchObject({ fields: { Status: "New" }, profileApplied: true });
    expect(Object.keys(result.fields)).toEqual(["Status"]);
  });

  it("lets explicit fields, allFields and raw bypass the profile", async () => {
    await store.save(ID, "Incident", { read: ["Status"] });
    fetchMock.queueToken().queueJson(record).queueJson(record).queueJson(record);
    const args = { businessObject: ID, recId: "rec-1" };

    const explicit = await mcp.json("get_business_object", { ...args, fields: ["Description"] });
    expect(explicit.fields).toEqual({ Description: "Down" });
    expect(explicit.profileApplied).toBeUndefined();
    const all = await mcp.json("get_business_object", { ...args, allFields: true });
    expect(Object.keys(all.fields)).toHaveLength(3);
    expect(await mcp.json("get_business_object", { ...args, raw: true })).toEqual(record);
  });

  it("requests only profile fields when searching", async () => {
    await store.save(ID, "Incident", { read: ["Status"] });
    fetchMock.queueToken().queueJson(template).queueJson({ businessObjects: [], totalRows: 0 });
    const result = await mcp.json("search_business_objects", {
      businessObject: ID,
      filters: [{ fieldName: "Status", operator: "eq", value: "New" }],
    });
    expect(result.profileApplied).toBe(true);
    expect(JSON.parse(fetchMock.last().body!).fields).toEqual(["FI:Status"]);
  });

  it("names the profile when a saved field no longer exists", async () => {
    await store.save(ID, "Incident", { read: ["Gone"] });
    fetchMock.queueToken().queueJson(record).queueJson(template);
    const result = await mcp.call("get_business_object", { businessObject: ID, recId: "rec-1" });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/profile for "Incident".*"Gone"/s);
  });

  it("fills defaults on create, never overriding the caller, and reports them", async () => {
    await store.save(ID, "Incident", { create: { defaults: { Source: "Chat", Status: "New" } } });
    fetchMock.queueToken().queueJson(template).queueJson({ busObRecId: "r", busObPublicId: "2" });
    const result = await mcp.json("create_business_object", {
      businessObject: ID,
      fields: { "Incident Status": "Assigned" },
    });
    expect(result.profileDefaultsApplied).toEqual({ Source: "Chat" });
    const sent = JSON.parse(fetchMock.last().body!).fields.map((f: any) => [f.name, f.value]);
    expect(Object.fromEntries(sent)).toEqual({ Status: "Assigned", Source: "Chat" });
  });

  it("does not add defaults on update", async () => {
    await store.save(ID, "Incident", { create: { defaults: { Source: "Chat" } } });
    fetchMock.queueToken().queueJson(template).queueJson({ busObRecId: "r", busObPublicId: "2" });
    await mcp.json("update_business_object", { businessObject: ID, recId: "r", fields: { Status: "Closed" } });
    expect(JSON.parse(fetchMock.last().body!).fields).toHaveLength(1);
  });
});
