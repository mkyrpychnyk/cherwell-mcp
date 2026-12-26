import type { MapObject, SchemaMap } from "./schema-map.js";

const MAX_DIAGRAM_FIELDS = 300;
const MAX_DIAGRAM_EDGES = 150;

// Words the Mermaid parser rejects or reads as directives, in any letter case.
const RESERVED =
  /^(accdescr|acctitle|class|classdef|direction|end|erdiagram|fk|many|one|pk|style|subgraph|title|to|uk)$/i;

export interface SchemaDiagram {
  mermaid: string;
  /** What was left out, so nobody mistakes the diagram for the whole schema. */
  omitted: string[];
}

/**
 * Draws a diagram small enough to read. An explicit selection shows its objects and their non-lookup
 * neighbors; a whole-system map shows major objects only.
 */
export function schemaDiagram(map: SchemaMap, explicitSelection: boolean): SchemaDiagram {
  const omitted: string[] = [];
  const major = map.objects.filter(({ kind }) => kind === "major");
  const drawn = explicitSelection || major.length === 0 ? map.objects : major;
  if (drawn.length < map.objects.length) {
    omitted.push(`${map.objects.length - drawn.length} supporting and lookup objects`);
  }

  const drawnIds = new Set(drawn.map(({ id }) => id));
  const names = new Map(drawn.map(({ id, name }) => [id, name]));
  const edges = new Map<string, string>();
  const lookups = new Set<string>();
  const identifiers = uniqueIdentifiers();

  for (const object of drawn) {
    for (const { target, targetName, targetKind, cardinality } of object.relationships) {
      if (!drawnIds.has(target)) {
        if (!explicitSelection) {
          continue;
        }
        if (targetKind === "lookup") {
          lookups.add(target);
          continue;
        }
        names.set(target, targetName);
      }
      const pair = [object.id, target].sort().join("|");
      if (!edges.has(pair)) {
        const { line, label } = connector(cardinality);
        edges.set(pair, `  ${identifiers(object.id, object.name)} ${line} ${identifiers(target, targetName)} : "${label}"`);
      }
    }
  }
  if (lookups.size > 0) {
    omitted.push(`${lookups.size} linked lookup objects`);
  }
  if (edges.size > MAX_DIAGRAM_EDGES) {
    omitted.push(`${edges.size - MAX_DIAGRAM_EDGES} of ${edges.size} links`);
  }

  const withFields = drawn.reduce((total, { fields }) => total + fields.length, 0) <= MAX_DIAGRAM_FIELDS;
  if (!withFields) {
    omitted.push("fields (select fewer objects to see them in the diagram)");
  }

  const entities = [...names].map(([id, name]) => {
    const heading = `  ${identifiers(id, name)}["${quoted(name)}"]`;
    const object = withFields ? drawn.find((candidate) => candidate.id === id) : undefined;
    return object?.fields.length ? `${heading} {\n${attributes(object)}\n  }` : heading;
  });
  return {
    mermaid: ["erDiagram", ...entities, ...[...edges.values()].slice(0, MAX_DIAGRAM_EDGES)].join("\n"),
    omitted,
  };
}

function attributes({ fields }: MapObject): string {
  return [...fields]
    .sort((a, b) => Number(b.required) - Number(a.required))
    .map(({ type, name, required }) => `    ${word(type)} ${word(name)}${required ? ' "required"' : ""}`)
    .join("\n");
}

function connector(cardinality: string): { line: string; label: string } {
  const sides = /^([1N]) → ([1N])$/.exec(cardinality);
  const label = quoted(cardinality || "unspecified");
  // Unknown wording gets a dotted line with the original text instead of a guessed meaning.
  return sides
    ? { line: `${sides[1] === "N" ? "}o" : "||"}--${sides[2] === "N" ? "o{" : "||"}`, label }
    : { line: "}o..o{", label };
}

/** Mermaid identifiers are limited to word characters; different objects must not collapse into one. */
function uniqueIdentifiers(): (id: string, name: string) => string {
  const byId = new Map<string, string>();
  const used = new Set<string>();
  return (id, name) => {
    const existing = byId.get(id);
    if (existing) {
      return existing;
    }
    const base = word(name);
    let identifier = base;
    for (let suffix = 2; used.has(identifier); suffix++) {
      identifier = `${base}_${suffix}`;
    }
    used.add(identifier);
    byId.set(id, identifier);
    return identifier;
  };
}

function word(text: string): string {
  const cleaned = text.replace(/[^A-Za-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
  return /^[A-Za-z]/.test(cleaned) && !RESERVED.test(cleaned) ? cleaned : `x_${cleaned || "unnamed"}`;
}

/** Mermaid has no escaping inside quotes, and characters such as %, ; or [ break the whole diagram. */
function quoted(text: string): string {
  const safe = text
    .replace(/"/g, "'")
    .replace(/[^\p{L}\p{N} _.,()\/&':→-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return safe || "unnamed";
}
