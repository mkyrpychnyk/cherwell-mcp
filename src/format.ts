import type {
  BusinessObjectRecord,
  BusObSummary,
  BusinessObjectTemplate,
  QuickSearchResult,
  SearchResult,
} from "./api.js";

/**
 * Cherwell returns seven keys of metadata per field (fieldId, fullFieldId, html, dirty,
 * displayName, name, value). A single Incident weighs in around 110 KB that way, which is
 * more than an LLM context can afford, so tools return these compact shapes by default and
 * the untouched API response only when the caller asks for raw output.
 */

export interface CompactRecord {
  busObId: string;
  busObPublicId: string;
  busObRecId: string;
  fields: Record<string, string>;
}

export function compactRecord(record: BusinessObjectRecord, only?: string[]): CompactRecord {
  const wanted = only?.map((name) => name.trim().toLowerCase());

  const fields: Record<string, string> = {};
  for (const field of record.fields ?? []) {
    if (
      wanted &&
      !wanted.includes(field.name?.toLowerCase()) &&
      !wanted.includes(field.displayName?.toLowerCase() ?? "")
    ) {
      continue;
    }
    fields[field.name] = field.value;
  }

  return {
    busObId: record.busObId,
    busObPublicId: record.busObPublicId,
    busObRecId: record.busObRecId,
    fields,
  };
}

export function compactSearchResult(
  result: SearchResult,
  only?: string[]
): { totalRows: number; businessObjects: CompactRecord[] } {
  return {
    totalRows: result.totalRows,
    businessObjects: (result.businessObjects ?? []).map((record) => compactRecord(record, only)),
  };
}

export function compactSummaries(
  summaries: BusObSummary[]
): { busObId: string; name: string; displayName?: string }[] {
  return (summaries ?? []).map(({ busObId, name, displayName }) => ({ busObId, name, displayName }));
}

export function compactTemplate(
  template: BusinessObjectTemplate
): { fields: { name: string; displayName?: string }[] } {
  return {
    fields: (template.fields ?? []).map(({ name, displayName }) => ({ name, displayName })),
  };
}

const MAX_SNIPPET_LENGTH = 300;

/** Quick Search has no paging, so long groups are cut here; `found` keeps the number Cherwell returned. */
export function compactQuickSearch(result: QuickSearchResult, limitPerObject: number) {
  return (result.groups ?? [])
    .map((group) => ({ ...group, hits: group.simpleResultsListItems ?? [] }))
    .filter(({ hits }) => hits.length > 0)
    .map(({ title, targetId, hits }) => {
      const items = hits.slice(0, limitPerObject).map((hit) => ({
        publicId: hit.publicId ?? undefined,
        busObRecId: hit.busObRecId ?? undefined,
        title: hit.title ?? undefined,
        subTitle: hit.subTitle || undefined,
        text: hit.text ? shorten(hit.text) : undefined,
      }));
      return {
        businessObject: title ?? undefined,
        busObId: targetId ?? undefined,
        found: hits.length,
        shown: items.length,
        items,
      };
    });
}

function shorten(text: string): string {
  return text.length > MAX_SNIPPET_LENGTH ? `${text.slice(0, MAX_SNIPPET_LENGTH)}…` : text;
}
