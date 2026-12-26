import type { TemplateField } from "./api.js";
import type { CherwellClient } from "./client.js";
import { CherwellApiError } from "./errors.js";

export type LoginIdType = "Internal" | "Windows";

export interface CherwellUser {
  recordId: string;
  publicId?: string | null;
  displayName?: string | null;
  accountLocked?: boolean;
  securityGroupId?: string | null;
  fields?: TemplateField[] | null;
}

export interface Team {
  teamId: string;
  teamName: string;
}

export type UserRef = { loginId: string; loginIdType?: LoginIdType } | { publicId: string } | { userRecId: string };

/** Cherwell users, teams and team membership. */
export class Directory {
  constructor(private readonly client: CherwellClient) {}

  async getUser(ref: Exclude<UserRef, { userRecId: string }>): Promise<CherwellUser> {
    let user: CherwellUser | undefined;
    if ("loginId" in ref) {
      // Sent as a query parameter: IIS rejects or rewrites "DOMAIN\user" inside a path.
      const query = new URLSearchParams({ loginid: ref.loginId, loginidtype: ref.loginIdType ?? "Internal" });
      user = await this.client.request<CherwellUser>(`api/V2/getuserbyloginid?${query}`);
    } else {
      const response = await this.client.request<{ users?: CherwellUser[] | null }>(
        `api/V1/getuserbypublicid/publicid/${encodeURIComponent(ref.publicId)}`
      );
      user = response.users?.[0];
    }
    if (!user?.recordId) {
      throw new CherwellApiError(`User "${"loginId" in ref ? ref.loginId : ref.publicId}" was not found.`);
    }
    return user;
  }

  async resolveUserRecId(ref: UserRef): Promise<string> {
    return "userRecId" in ref ? ref.userRecId : (await this.getUser(ref)).recordId;
  }

  async listTeams(): Promise<Team[]> {
    return (await this.client.request<{ teams?: Team[] | null }>("api/V1/getteams")).teams ?? [];
  }

  async getUserTeams(userRecId: string): Promise<Team[]> {
    const response = await this.client.request<{ teams?: Team[] | null }>(
      `api/V1/getusersteams/userrecordid/${encodeURIComponent(userRecId)}`
    );
    return response.teams ?? [];
  }

  /** Finds exactly one team by ID or case-insensitive name. */
  async resolveTeam(nameOrId: string): Promise<Team> {
    const teams = await this.listTeams();
    const wanted = nameOrId.trim().toLowerCase();
    const byId = teams.filter((team) => team.teamId.toLowerCase() === wanted);
    const matches = byId.length > 0 ? byId : teams.filter((team) => team.teamName.trim().toLowerCase() === wanted);
    if (matches.length === 1) {
      return matches[0];
    }
    throw new CherwellApiError(
      matches.length > 1
        ? `Several teams are named "${nameOrId}". Nothing was changed; use a teamId: ${JSON.stringify(matches)}`
        : `Team "${nameOrId}" was not found. Use list_teams to see available teams.`
    );
  }

  async addToTeam(userRecId: string, teamId: string): Promise<void> {
    await this.client.request("api/V1/addusertoteam", {
      method: "POST",
      body: { teamId, userRecordId: userRecId, userIsTeamManager: false },
    });
  }

  async removeFromTeam(userRecId: string, teamId: string): Promise<void> {
    await this.client.request(
      `api/V1/removeuserfromteam/teamid/${encodeURIComponent(teamId)}/userrecordid/${encodeURIComponent(userRecId)}`,
      { method: "DELETE" }
    );
  }
}
