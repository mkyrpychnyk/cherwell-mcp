import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";

const profileSchema = z.object({
  name: z.string(),
  read: z.array(z.string()).optional(),
  create: z
    .object({
      fields: z.array(z.string()).optional(),
      defaults: z.record(z.string(), z.string()).optional(),
    })
    .optional(),
  update: z.array(z.string()).optional(),
  notes: z.string().optional(),
});

const fileSchema = z.record(z.string(), z.record(z.string(), profileSchema));

export type ObjectProfile = z.infer<typeof profileSchema>;
export type ProfilePatch = Partial<Omit<ObjectProfile, "name">>;
type ProfileFile = z.infer<typeof fileSchema>;

/**
 * User-maintained field sets per business object, kept in one JSON file keyed by Cherwell host
 * and busObId. The file is re-read on every access so manual edits take effect immediately.
 */
export class ProfileStore {
  private readonly host: string;
  private pendingWrite: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly file: string,
    baseUrl: string
  ) {
    this.host = URL.canParse(baseUrl) ? new URL(baseUrl).host : baseUrl;
  }

  async list(): Promise<Record<string, ObjectProfile>> {
    return (await this.load())[this.host] ?? {};
  }

  async get(busObId: string): Promise<ObjectProfile | undefined> {
    return (await this.list())[busObId.toLowerCase()];
  }

  /** Merges the patch into the stored profile; sections absent from the patch are kept. */
  async save(busObId: string, name: string, patch: ProfilePatch): Promise<ObjectProfile> {
    return this.mutate((profiles) => {
      const key = busObId.toLowerCase();
      const given = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
      const profile: ObjectProfile = { ...profiles[key], ...given, name };
      profiles[key] = profile;
      return profile;
    });
  }

  async delete(busObId: string): Promise<boolean> {
    return this.mutate((profiles) => {
      const key = busObId.toLowerCase();
      const existed = key in profiles;
      delete profiles[key];
      return existed;
    });
  }

  /** Runs read-modify-write cycles one at a time so parallel tool calls do not lose updates. */
  private mutate<T>(change: (profiles: Record<string, ObjectProfile>) => T): Promise<T> {
    const run = this.pendingWrite.then(async () => {
      const content = await this.load();
      const profiles = (content[this.host] ??= {});
      const result = change(profiles);
      await this.write(content);
      return result;
    });
    this.pendingWrite = run.catch(() => undefined);
    return run;
  }

  private async load(): Promise<ProfileFile> {
    let text: string;
    try {
      text = await readFile(this.file, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return {};
      }
      throw error;
    }

    try {
      return fileSchema.parse(JSON.parse(text.replace(/^\uFEFF/, "")));
    } catch (error) {
      throw new Error(
        `Object profile file ${this.file} is not valid; fix or remove it (it was left untouched). ` +
          `Details: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  private async write(content: ProfileFile): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true });
    const temporary = `${this.file}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, `${JSON.stringify(content, null, 2)}\n`, "utf8");
      await rename(temporary, this.file);
    } catch (error) {
      await rm(temporary, { force: true });
      throw error;
    }
  }
}
