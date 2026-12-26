import { z } from "zod";
import type { CherwellApi } from "../api.js";
import type { ObjectProfile, ProfileStore } from "../profiles.js";
import { businessObject, fail, ok, READ, type ToolContext } from "./shared.js";

const BUSOB_ID = /^[0-9a-f]{32}$/i;

const fieldList = z.array(z.string().min(1));

export function registerProfileTools({ server, api, options: { profiles } }: ToolContext): void {
  if (!profiles) {
    return;
  }

  server.registerTool(
    "list_object_profiles",
    {
      description:
        "List the user's saved object profiles: which fields to read, ask for on create and change on update, " +
        "default values for new records, and process notes. Check this before working with records.",
      annotations: { ...READ, openWorldHint: false },
      inputSchema: z.object({ businessObject: businessObject.optional() }),
    },
    async ({ businessObject: busOb }) => {
      try {
        if (!busOb) {
          return ok(Object.entries(await profiles.list()).map(([busObId, profile]) => ({ busObId, ...profile })));
        }
        const busObId = await api.resolveBusObId(busOb);
        const profile = await profiles.get(busObId);
        return ok(profile ? [{ busObId, ...profile }] : []);
      } catch (error) {
        return fail(error);
      }
    }
  );

  server.registerTool(
    "save_object_profile",
    {
      description:
        "Save the user's preferred fields for a business object in a local file, so they need not be repeated. " +
        "Only the sections you pass are replaced; the rest of an existing profile is kept. Field names are " +
        "checked against the Cherwell schema. Use only when the user asks to save or change a profile.",
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: z.object({
        businessObject,
        read: fieldList.optional().describe("Fields returned by default when reading or searching."),
        create: z
          .object({
            fields: fieldList.optional().describe("Fields to ask the user for when creating a record."),
            defaults: z
              .record(z.string(), z.string())
              .optional()
              .describe("Values filled in on create when the caller does not provide them."),
          })
          .optional()
          .describe("Replaces the whole create section: pass both fields and defaults to keep both."),
        update: fieldList.optional().describe("Fields usually changed on update."),
        notes: z.string().optional().describe("Process rules for this object that the schema does not express."),
      }),
    },
    async ({ businessObject: busOb, read, create, update, notes }) => {
      if (!read && !create && !update && notes === undefined) {
        return fail(new Error("Provide at least one of read, create, update or notes."));
      }
      try {
        const busObId = await api.resolveBusObId(busOb);
        const patch = {
          read: read && (await api.resolveFieldNames(busObId, read)),
          create: create && {
            ...(create.fields ? { fields: await api.resolveFieldNames(busObId, create.fields) } : {}),
            ...(create.defaults ? { defaults: await canonicalizeKeys(api, busObId, create.defaults) } : {}),
          },
          update: update && (await api.resolveFieldNames(busObId, update)),
          notes,
        };
        const name = BUSOB_ID.test(busOb.trim()) ? ((await profiles.get(busObId))?.name ?? busObId) : busOb.trim();
        return ok({ busObId, ...(await profiles.save(busObId, name, patch)) });
      } catch (error) {
        return fail(error);
      }
    }
  );

  server.registerTool(
    "delete_object_profile",
    {
      description: "Delete a saved object profile from the local file. Does not touch any Cherwell data.",
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
      inputSchema: z.object({ businessObject }),
    },
    async ({ businessObject: busOb }) => {
      try {
        const busObId = await api.resolveBusObId(busOb);
        return ok({ busObId, deleted: await profiles.delete(busObId) });
      } catch (error) {
        return fail(error);
      }
    }
  );
}

/** Fields to read for this object according to its profile, or undefined when there is nothing to apply. */
export async function profileReadFields(
  api: CherwellApi,
  profiles: ProfileStore | undefined,
  busObId: string
): Promise<string[] | undefined> {
  const profile = await profiles?.get(busObId);
  if (!profile?.read?.length) {
    return undefined;
  }
  return withProfileContext(profile, () => api.resolveFieldNames(busObId, profile.read!));
}

/** Adds the profile's default values for fields the caller left out; reports what was added. */
export async function withProfileDefaults(
  api: CherwellApi,
  profiles: ProfileStore | undefined,
  busObId: string,
  fields: Record<string, string>
): Promise<{ fields: Record<string, string>; applied: Record<string, string> }> {
  const profile = await profiles?.get(busObId);
  const defaults = profile?.create?.defaults;
  if (!profile || !defaults || Object.keys(defaults).length === 0) {
    return { fields, applied: {} };
  }

  const provided = await canonicalizeKeys(api, busObId, fields);
  const resolvedDefaults = await withProfileContext(profile, () => canonicalizeKeys(api, busObId, defaults));
  const applied = Object.fromEntries(Object.entries(resolvedDefaults).filter(([name]) => !(name in provided)));
  return { fields: { ...provided, ...applied }, applied };
}

async function canonicalizeKeys(
  api: CherwellApi,
  busObId: string,
  values: Record<string, string>
): Promise<Record<string, string>> {
  const names = await api.resolveFieldNames(busObId, Object.keys(values));
  return Object.fromEntries(Object.values(values).map((value, index) => [names[index], value]));
}

async function withProfileContext<T>(profile: ObjectProfile, action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    throw new Error(
      `The saved profile for "${profile.name}" could not be applied; update it with save_object_profile. ` +
        `${error instanceof Error ? error.message : String(error)}`
    );
  }
}
