import { z } from "zod";
import type { CherwellUser, UserRef } from "../directory.js";
import { ADDITIVE, DESTRUCTIVE, fail, ok, raw, READ, type ToolContext } from "./shared.js";

const loginId = z.string().min(1).optional().describe('Login ID, e.g. "jsmith" or "DOMAIN\\jsmith".');
const loginIdType = z
  .enum(["Internal", "Windows"])
  .default("Internal")
  .describe('Kind of loginId: "Internal" for Cherwell logins, "Windows" for domain accounts.');
const userRecId = z.string().min(1).optional().describe("User record ID (recordId from get_user).");
const memberRef = { loginId, loginIdType, userRecId };
const team = z.string().min(1).describe("Team name or teamId from list_teams.");

export function registerDirectoryTools({ server, api, options }: ToolContext): void {
  server.registerTool(
    "get_user",
    {
      description: "Look up a Cherwell user. Provide exactly one of loginId / publicId.",
      annotations: READ,
      inputSchema: z.object({
        loginId,
        loginIdType,
        publicId: z.string().min(1).optional().describe("Public ID of the user."),
        raw,
      }),
    },
    async ({ loginId: login, loginIdType: type, publicId, raw: rawOutput }) => {
      if (!login === !publicId) {
        return fail(new Error("Provide exactly one of loginId or publicId."));
      }
      try {
        const user = await api.directory.getUser(
          login ? { loginId: login, loginIdType: type } : { publicId: publicId! }
        );
        return ok(rawOutput ? user : compactUser(user));
      } catch (error) {
        return fail(error);
      }
    }
  );

  server.registerTool(
    "list_teams",
    {
      description: "List Cherwell teams with their IDs.",
      annotations: READ,
      inputSchema: z.object({
        nameContains: z.string().optional().describe("Case-insensitive part of the team name."),
      }),
    },
    async ({ nameContains }) => {
      try {
        const needle = nameContains?.trim().toLowerCase() ?? "";
        const teams = await api.directory.listTeams();
        return ok(teams.filter(({ teamName }) => teamName.toLowerCase().includes(needle)).map(identify));
      } catch (error) {
        return fail(error);
      }
    }
  );

  server.registerTool(
    "get_user_teams",
    {
      description: "List the teams a user belongs to. Provide exactly one of loginId / userRecId.",
      annotations: READ,
      inputSchema: z.object(memberRef),
    },
    async (args) => {
      try {
        const user = await api.directory.resolveUserRecId(memberOf(args));
        return ok((await api.directory.getUserTeams(user)).map(identify));
      } catch (error) {
        return fail(error);
      }
    }
  );

  if (options.readOnly) {
    return;
  }

  server.registerTool(
    "add_user_to_team",
    {
      description:
        "Add a user to a team as a regular member. This can change the user's access and work routing. " +
        "Provide exactly one of loginId / userRecId.",
      annotations: { ...ADDITIVE, idempotentHint: true },
      inputSchema: z.object({ ...memberRef, team }),
    },
    async ({ team: teamRef, ...args }) => {
      try {
        const member = memberOf(args);
        const target = await api.directory.resolveTeam(teamRef);
        const user = await api.directory.resolveUserRecId(member);
        await api.directory.addToTeam(user, target.teamId);
        return ok({ added: true, userRecId: user, ...identify(target) });
      } catch (error) {
        return fail(error);
      }
    }
  );

  server.registerTool(
    "remove_user_from_team",
    {
      description:
        "Remove a user from a team. This can take away the user's access. " +
        "Provide exactly one of loginId / userRecId.",
      annotations: DESTRUCTIVE,
      inputSchema: z.object({ ...memberRef, team }),
    },
    async ({ team: teamRef, ...args }) => {
      try {
        const member = memberOf(args);
        const target = await api.directory.resolveTeam(teamRef);
        const user = await api.directory.resolveUserRecId(member);
        await api.directory.removeFromTeam(user, target.teamId);
        return ok({ removed: true, userRecId: user, ...identify(target) });
      } catch (error) {
        return fail(error);
      }
    }
  );
}

function memberOf(args: { loginId?: string; loginIdType: "Internal" | "Windows"; userRecId?: string }): UserRef {
  if (!args.loginId === !args.userRecId) {
    throw new Error("Provide exactly one of loginId or userRecId.");
  }
  return args.loginId ? { loginId: args.loginId, loginIdType: args.loginIdType } : { userRecId: args.userRecId! };
}

function identify({ teamId, teamName }: { teamId: string; teamName: string }) {
  return { teamId, teamName };
}

/** User records are mostly empty fields, so only the filled ones are returned. */
function compactUser(user: CherwellUser) {
  return {
    recordId: user.recordId,
    publicId: user.publicId ?? undefined,
    displayName: user.displayName ?? undefined,
    accountLocked: user.accountLocked,
    securityGroupId: user.securityGroupId ?? undefined,
    fields: Object.fromEntries((user.fields ?? []).filter(({ value }) => value).map(({ name, value }) => [name, value])),
  };
}
