import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { BusObSummary, CherwellApi } from "./api.js";
import type { OneStep } from "./one-steps.js";
import { renderSchemaPage } from "./schema-page.js";

export interface SchemaField {
  name: string;
  displayName?: string | null;
  description?: string | null;
  category?: string | null;
  details?: string | null;
  type?: string | null;
  maximumSize?: string | null;
  wholeDigits?: number | null;
  decimalDigits?: number | null;
  required?: boolean;
  readOnly?: boolean;
  calculated?: boolean;
  autoFill?: boolean;
  validated?: boolean;
}

export interface BusinessObjectSchema {
  busObId: string;
  name: string;
  fieldDefinitions?: SchemaField[] | null;
  relationships?:
    | {
        relationshipId: string;
        displayName?: string | null;
        description?: string | null;
        cardinality?: string | null;
        target?: string | null;
      }[]
    | null;
}

export interface MapField {
  name: string;
  displayName: string;
  description: string;
  /** Folder that organizes the field in CSM Administrator. */
  category: string;
  /** Attributes as reported by Cherwell, including validation information. */
  details: string;
  type: string;
  size: string;
  required: boolean;
  readOnly: boolean;
  calculated: boolean;
  autoFill: boolean;
  /** Validation is defined for the field; `details` describes it. */
  validated: boolean;
}

export interface MapRelationship {
  name: string;
  description: string;
  /** "1 → N" style, read from this object to the target; unknown wording is kept as reported. */
  cardinality: string;
  /** Lower-case busObId when the target is known, otherwise whatever Cherwell reported. */
  target: string;
  targetName: string;
  targetKind: ObjectKind;
}

export const OBJECT_KINDS = ["major", "supporting", "lookup"] as const;
export type ObjectKind = (typeof OBJECT_KINDS)[number] | "other";

export interface MapObject {
  id: string;
  kind: ObjectKind;
  /** Id of the group leader when the object is a member of a business object group. */
  parent?: string;
  name: string;
  fields: MapField[];
  relationships: MapRelationship[];
  /** One-Step Actions the API account can see. */
  oneSteps: OneStep[];
  /** Why the actions could not be read; an empty list alone would look like "none". */
  oneStepsError?: string;
}

export interface SchemaMap {
  host: string;
  generatedAt: string;
  objects: MapObject[];
  failed: { businessObject: string; error: string }[];
}

const PARALLEL_REQUESTS = 4;

/** Reads the schemas of the given objects (major, supporting and lookup objects by default); one failure does not stop the rest. */
export async function loadSchemaMap(
  api: CherwellApi,
  host: string,
  selection: { businessObjects?: string[]; kinds?: readonly ObjectKind[] } = {}
): Promise<SchemaMap> {
  const summaries = await api.getSummaries("All");
  const known = flatten(summaries);
  const { kinds, parents } = describeGroups(summaries);
  const wantedKinds = selection.kinds ?? OBJECT_KINDS;
  const requested =
    selection.businessObjects ??
    known.map(({ busObId }) => busObId).filter((id) => wantedKinds.includes(kinds.get(id.toLowerCase()) ?? "other"));
  const names = new Map(known.map(({ busObId, name, displayName }) => [busObId.toLowerCase(), displayName || name]));

  const schemas = new Map<string, BusinessObjectSchema>();
  const oneSteps = new Map<string, Pick<MapObject, "oneSteps" | "oneStepsError">>();
  const failed: SchemaMap["failed"] = [];
  const queue = [...new Set(requested)];
  await Promise.all(
    Array.from({ length: PARALLEL_REQUESTS }, async () => {
      for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
        try {
          const busObId = await api.resolveBusObId(next);
          schemas.set(busObId.toLowerCase(), await api.getSchema(busObId));
          oneSteps.set(
            busObId.toLowerCase(),
            await api.getOneSteps(busObId).then(
              (found) => ({ oneSteps: found }),
              (error) => ({ oneSteps: [], oneStepsError: messageOf(error) })
            )
          );
        } catch (error) {
          failed.push({
            businessObject: names.get(next.toLowerCase()) ?? next,
            error: messageOf(error),
          });
        }
      }
    })
  );

  // Cherwell may name a relationship target by ID or by name; both lead to the same object.
  const idByName = new Map<string, string>();
  for (const { busObId, name, displayName } of known) {
    idByName.set(name.toLowerCase(), busObId.toLowerCase());
    if (displayName && !idByName.has(displayName.toLowerCase())) {
      idByName.set(displayName.toLowerCase(), busObId.toLowerCase());
    }
  }
  for (const [id, schema] of schemas) {
    idByName.set(schema.name.toLowerCase(), id);
  }

  const objects = [...schemas].map(([id, schema]) => ({
    id,
    kind: kinds.get(id) ?? "other",
    ...(parents.has(id) && { parent: parents.get(id) }),
    name: names.get(id) ?? schema.name,
    fields: (schema.fieldDefinitions ?? []).map(toMapField).sort(byName),
    relationships: (schema.relationships ?? [])
      .map((relationship) => {
        const reported = relationship.target?.trim() ?? "";
        const target = names.has(reported.toLowerCase())
          ? reported.toLowerCase()
          : (idByName.get(reported.toLowerCase()) ?? reported);
        return {
          name: relationship.displayName || relationship.relationshipId,
          description: relationship.description ?? "",
          cardinality: formatCardinality(relationship.cardinality ?? ""),
          target,
          targetName: names.get(target) ?? schemas.get(target)?.name ?? (reported || "Unknown"),
          targetKind: kinds.get(target) ?? ("other" as const),
        };
      })
      .sort(byName),
    ...(oneSteps.get(id) ?? { oneSteps: [] }),
  }));

  return { host, generatedAt: new Date().toISOString(), objects: objects.sort(byName), failed };
}

/** Writes the map as a page or as plain data under a time-stamped name, so earlier maps stay available for comparison. */
export async function saveSchemaMap(directory: string, map: SchemaMap, format: "json" | "html"): Promise<string> {
  await mkdir(directory, { recursive: true });
  const stamp = map.generatedAt.replace(/\.\d+Z$/, "").replace("T", "-").replaceAll(":", "");
  const file = join(directory, `${map.host.replace(/[^a-z0-9.-]/gi, "_")}-${stamp}.${format}`);
  await writeFile(file, format === "html" ? renderSchemaPage(map) : JSON.stringify(map), "utf8");
  return file;
}

/** Turns "OneToMany", "one-to-many" or "1:N" into "1 → N". */
export function formatCardinality(reported: string): string {
  const sides = /^(one|many|1|n|m)\W*(?:to|:|-)\W*(one|many|1|n|m)$/i.exec(reported.trim());
  const symbol = (side: string) => (/^(one|1)$/i.test(side) ? "1" : "N");
  return sides ? `${symbol(sides[1])} → ${symbol(sides[2])}` : reported.trim();
}

function toMapField(field: SchemaField): MapField {
  return {
    name: field.name,
    displayName: field.displayName ?? "",
    description: field.description ?? "",
    category: field.category?.trim() ?? "",
    details: field.details?.trim() ?? "",
    type: field.type || "Unknown",
    size: fieldSize(field),
    required: field.required ?? false,
    readOnly: field.readOnly ?? false,
    calculated: field.calculated ?? false,
    autoFill: field.autoFill ?? false,
    validated: field.validated ?? false,
  };
}

function fieldSize({ maximumSize, wholeDigits, decimalDigits }: SchemaField): string {
  if (maximumSize && maximumSize !== "0") {
    return maximumSize;
  }
  return wholeDigits ? `${wholeDigits}.${decimalDigits ?? 0}` : "";
}

function kindOf({ major, supporting, lookup }: BusObSummary): ObjectKind {
  return major ? "major" : lookup ? "lookup" : supporting ? "supporting" : "other";
}

type GroupedSummary = BusObSummary & { groupSummaries?: GroupedSummary[] | null };

/** Members without a kind of their own take the kind of their group leader, so they are not lost from the map. */
function describeGroups(summaries: GroupedSummary[]) {
  const kinds = new Map<string, ObjectKind>();
  const parents = new Map<string, string>();
  const visit = (members: GroupedSummary[], parent?: string) => {
    for (const summary of members) {
      const id = summary.busObId.toLowerCase();
      // Cherwell may list a member both at the top level and inside its group; a leader may list itself.
      if (parent && parent !== id && !parents.has(id) && parents.get(parent) !== id) {
        parents.set(id, parent);
      }
      const own = kindOf(summary);
      const kind = own === "other" && parent ? (kinds.get(parent) ?? own) : own;
      if (kind !== "other" || !kinds.has(id)) {
        kinds.set(id, kind);
      }
      visit(summary.groupSummaries ?? [], id);
    }
  };
  visit(summaries ?? []);
  return { kinds, parents };
}

function flatten(summaries: GroupedSummary[]): BusObSummary[] {
  return (summaries ?? []).flatMap((summary) => [summary, ...flatten(summary.groupSummaries ?? [])]);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function byName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name);
}
