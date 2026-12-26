import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectTools, type Harness } from "./helpers/mcp-harness.js";
import { FetchMock } from "./helpers/mock-fetch.js";

const teams = {
  hasError: false,
  teams: [
    { teamId: "t1", teamName: "Service Desk" },
    { teamId: "t2", teamName: "Network" },
    { teamId: "t3", teamName: "network" },
  ],
};
const user = {
  recordId: "u1",
  publicId: "Ann",
  displayName: "Ann Lee",
  accountLocked: false,
  fields: [
    { name: "Email", value: "ann@example.com" },
    { name: "Phone", value: "" },
  ],
};

describe("users and teams", () => {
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

  it("looks up a domain login through the query string and drops empty fields", async () => {
    fetchMock.queueJson(user);
    const result = await mcp.json("get_user", { loginId: "CORP\\ann", loginIdType: "Windows" });
    expect(result).toEqual({
      recordId: "u1",
      publicId: "Ann",
      displayName: "Ann Lee",
      accountLocked: false,
      fields: { Email: "ann@example.com" },
    });
    const url = new URL(fetchMock.last().url);
    expect(url.pathname).toBe("/CherwellAPI/api/V2/getuserbyloginid");
    expect(Object.fromEntries(url.searchParams)).toEqual({ loginid: "CORP\\ann", loginidtype: "Windows" });
  });

  it("reports a missing user", async () => {
    fetchMock.queueJson({ users: [], hasError: false });
    expect((await mcp.call("get_user", { publicId: "nobody" })).content[0].text).toContain('"nobody" was not found');
    fetchMock.queueJson({ hasError: true, error: "Login does not exist" });
    expect((await mcp.call("get_user", { loginId: "x" })).content[0].text).toContain("Login does not exist");
  });

  it("requires exactly one user reference", async () => {
    for (const name of ["get_user", "get_user_teams"]) {
      expect((await mcp.call(name)).content[0].text).toContain("exactly one of loginId");
    }
    expect(fetchMock.requests).toHaveLength(0);
  });

  it("filters teams by name", async () => {
    fetchMock.queueJson(teams);
    expect(await mcp.json("list_teams", { nameContains: "desk" })).toEqual([
      { teamId: "t1", teamName: "Service Desk" },
    ]);
  });

  it("lists the teams of a user found by login", async () => {
    fetchMock.queueJson(user).queueJson({ teams: [teams.teams[0]] });
    expect(await mcp.json("get_user_teams", { loginId: "ann" })).toEqual([teams.teams[0]]);
    expect(fetchMock.last().url).toContain("getusersteams/userrecordid/u1");
  });

  it("adds a member by team name, never as a manager", async () => {
    fetchMock.queueJson(teams).queueText("");
    await mcp.json("add_user_to_team", { userRecId: "u1", team: "service desk" });
    expect(JSON.parse(fetchMock.last().body!)).toEqual({
      teamId: "t1",
      userRecordId: "u1",
      userIsTeamManager: false,
    });
  });

  it("changes nothing when the team name is ambiguous or unknown", async () => {
    fetchMock.queueJson(teams).queueJson(teams);
    const ambiguous = await mcp.call("remove_user_from_team", { userRecId: "u1", team: "Network" });
    expect(ambiguous.content[0].text).toMatch(/Several teams.*t2.*t3/s);
    const unknown = await mcp.call("add_user_to_team", { userRecId: "u1", team: "Nope" });
    expect(unknown.content[0].text).toContain("list_teams");
    expect(fetchMock.requests.every((request) => !/addusertoteam|removeuserfromteam/.test(request.url))).toBe(true);
  });

  it("removes a member by teamId", async () => {
    fetchMock.queueJson(teams).queueText("");
    await mcp.json("remove_user_from_team", { userRecId: "u1", team: "t3" });
    expect(fetchMock.last()).toMatchObject({ method: "DELETE" });
    expect(fetchMock.last().url).toContain("removeuserfromteam/teamid/t3/userrecordid/u1");
  });
});
