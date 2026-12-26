import type { CherwellClient } from "./client.js";
import { CherwellApiError } from "./errors.js";

export interface Attachment {
  attachmentId: string;
  attachmentFileName?: string | null;
  attachmentFileType?: string | null;
  attachmentType?: string | null;
  busObRecId?: string | null;
  displayText?: string | null;
  comment?: string | null;
  created?: string | null;
}

export interface RecordRef {
  recId?: string;
  publicId?: string;
}

export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024;
export const UPLOAD_PART_BYTES = 1024 * 1024;

/** Files and links attached to a Cherwell record. */
export class Attachments {
  constructor(private readonly client: CherwellClient) {}

  async list(busObId: string, ref: RecordRef): Promise<Attachment[]> {
    const response = await this.client.request<{ attachments?: Attachment[] | null }>(
      "api/V1/getbusinessobjectattachments",
      {
        method: "POST",
        body: {
          busObId,
          ...(ref.recId ? { busObRecId: ref.recId } : { busObPublicId: ref.publicId }),
          types: ["File", "FileManagerFile"],
          attachmentTypes: ["Imported", "Linked", "URL"],
          includeLinks: false,
        },
      }
    );
    return response.attachments ?? [];
  }

  async find(busObId: string, ref: RecordRef, attachmentId: string): Promise<Attachment> {
    const attachments = await this.list(busObId, ref);
    const wanted = attachmentId.trim().toLowerCase();
    const attachment = attachments.find((item) => item.attachmentId.toLowerCase() === wanted);
    if (!attachment) {
      throw new CherwellApiError(
        `Attachment "${attachmentId}" was not found on this record. Use list_attachments to see its attachments.`
      );
    }
    return attachment;
  }

  async download(busObId: string, recId: string, attachmentId: string): Promise<Buffer> {
    return this.client.download(
      `api/V1/getbusinessobjectattachment/attachmentid/${encodeURIComponent(attachmentId)}` +
        `/busobid/${encodeURIComponent(busObId)}/busobrecid/${encodeURIComponent(recId)}`,
      MAX_ATTACHMENT_BYTES
    );
  }

  /** Uploads in parts; Cherwell appends every part after the first to the ID the first one returned. */
  async upload(
    busObId: string,
    ref: RecordRef,
    file: { name: string; data: Buffer; displayName?: string }
  ): Promise<string> {
    let attachmentId: string | undefined;
    for (let offset = 0; offset < file.data.length; offset += UPLOAD_PART_BYTES) {
      const query = new URLSearchParams();
      if (attachmentId) {
        query.set("attachmentid", attachmentId);
      }
      if (file.displayName) {
        query.set("displaytext", file.displayName);
      }
      const path =
        `api/V1/uploadbusinessobjectattachment/filename/${encodeURIComponent(file.name)}` +
        `/busobid/${encodeURIComponent(busObId)}/${recordPath(ref)}/offset/${offset}/totalsize/${file.data.length}` +
        (query.size > 0 ? `?${query}` : "");

      try {
        const returnedId = await this.client.upload(path, file.data.subarray(offset, offset + UPLOAD_PART_BYTES));
        attachmentId ??= returnedId;
      } catch (error) {
        if (attachmentId) {
          throw new CherwellApiError(
            `Upload stopped at byte ${offset} of ${file.data.length}; an incomplete attachment ${attachmentId} ` +
              `may remain on the record. ${error instanceof Error ? error.message : String(error)}`
          );
        }
        throw error;
      }
      if (!attachmentId) {
        throw new CherwellApiError("Cherwell accepted the upload but did not return an attachment ID.");
      }
    }
    return attachmentId!;
  }

  async delete(busObId: string, ref: RecordRef, attachmentId: string): Promise<unknown> {
    return this.client.request(
      `api/V1/removebusinessobjectattachment/attachmentid/${encodeURIComponent(attachmentId)}` +
        `/busobid/${encodeURIComponent(busObId)}/${recordPath(ref)}`,
      { method: "DELETE" }
    );
  }
}

function recordPath(ref: RecordRef): string {
  return ref.recId
    ? `busobrecid/${encodeURIComponent(ref.recId)}`
    : `publicid/${encodeURIComponent(ref.publicId!)}`;
}
