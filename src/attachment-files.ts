import { mkdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { basename, isAbsolute, join, parse, relative, resolve, sep } from "node:path";
import { MAX_ATTACHMENT_BYTES } from "./attachments.js";

export const MAX_INLINE_TEXT_BYTES = 100 * 1024;
export const MAX_INLINE_IMAGE_BYTES = 3 * 1024 * 1024;

const MAX_NAME_LENGTH = 150;
const WINDOWS_RESERVED_NAME = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;

export type InlineContent = { kind: "image"; mimeType: string } | { kind: "text"; text: string };

/**
 * Decides by content, not by name or declared type, whether a file can go straight into the chat.
 * Returns undefined for binary formats and files too large to inline.
 */
export function classifyInline(data: Buffer): InlineContent | undefined {
  const mimeType = imageType(data);
  if (mimeType) {
    return data.length <= MAX_INLINE_IMAGE_BYTES ? { kind: "image", mimeType } : undefined;
  }
  if (data.length > MAX_INLINE_TEXT_BYTES || data.subarray(0, 5).toString("latin1") === "%PDF-") {
    return undefined;
  }
  const utf16 = data[0] === 0xff && data[1] === 0xfe;
  try {
    const text = new TextDecoder(utf16 ? "utf-16le" : "utf-8", { fatal: true }).decode(data);
    return text.includes("\0") ? undefined : { kind: "text", text };
  } catch {
    return undefined;
  }
}

function imageType(data: Buffer): string | undefined {
  const head = data.subarray(0, 12).toString("latin1");
  if (head.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (head.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (head.startsWith("GIF87a") || head.startsWith("GIF89a")) return "image/gif";
  if (head.startsWith("RIFF") && head.slice(8) === "WEBP") return "image/webp";
  return undefined;
}

/** Turns an untrusted file name from Cherwell into a plain name that is valid on every platform. */
export function safeFileName(name: string): string {
  const lastSegment = name.split(/[\\/]/).pop() ?? "";
  const cleaned = lastSegment
    .replace(/[<>:"|?*\u0000-\u001f\u007f]/g, "_")
    .replace(/^[.\s]+/, "")
    .replace(/[.\s]+$/, "");
  const { name: stem, ext } = parse(cleaned || "attachment");
  const shortExt = ext.slice(0, 20);
  const shortened = `${stem.slice(0, MAX_NAME_LENGTH - shortExt.length)}${shortExt}`;
  return WINDOWS_RESERVED_NAME.test(shortened) ? `_${shortened}` : shortened;
}

/** The only directory attachments are read from or written to. */
export class AttachmentDirectory {
  constructor(private readonly path: string) {}

  /** Saves under a safe name and never overwrites: adds " (1)", " (2)"… when the name is taken. */
  async save(untrustedName: string, data: Buffer): Promise<string> {
    const root = await this.root();
    const { name, ext } = parse(safeFileName(untrustedName));
    for (let attempt = 0; attempt < 1000; attempt++) {
      const target = join(root, attempt === 0 ? `${name}${ext}` : `${name} (${attempt})${ext}`);
      try {
        await writeFile(target, data, { flag: "wx" });
        return target;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
          throw error;
        }
      }
    }
    throw new Error(`Could not find a free file name for "${name}${ext}" in ${root}.`);
  }

  /** Reads a file only if it really lives inside the directory, after resolving symbolic links. */
  async read(filePath: string): Promise<{ name: string; data: Buffer }> {
    const root = await this.root();
    let real: string;
    try {
      real = await realpath(resolve(root, filePath));
    } catch {
      throw new Error(`File "${filePath}" was not found in the attachments directory ${root}.`);
    }

    const inside = relative(root, real);
    if (inside === "" || inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside)) {
      throw new Error(`Only files inside the attachments directory ${root} can be uploaded.`);
    }

    const info = await stat(real);
    if (!info.isFile()) {
      throw new Error(`"${filePath}" is not a regular file.`);
    }
    if (info.size === 0) {
      throw new Error(`"${filePath}" is empty.`);
    }
    if (info.size > MAX_ATTACHMENT_BYTES) {
      throw new Error(`"${filePath}" is ${info.size} bytes; the limit is ${MAX_ATTACHMENT_BYTES} bytes.`);
    }
    return { name: basename(real), data: await readFile(real) };
  }

  private async root(): Promise<string> {
    await mkdir(this.path, { recursive: true });
    return realpath(this.path);
  }
}
