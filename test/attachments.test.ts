import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AttachmentDirectory,
  classifyInline,
  MAX_INLINE_IMAGE_BYTES,
  MAX_INLINE_TEXT_BYTES,
  safeFileName,
} from "../src/attachment-files.js";
import { UPLOAD_PART_BYTES } from "../src/attachments.js";
import { connectTools, type Harness } from "./helpers/mcp-harness.js";
import { FetchMock } from "./helpers/mock-fetch.js";

const ID = "6dd53665c0c24cab86870a21cf6434ae";
const PNG = Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), Buffer.alloc(20)]);
const PDF = Buffer.from("%PDF-1.7 plain ascii body");

describe("safeFileName", () => {
  it.each([
    ["report.pdf", "report.pdf"],
    ["../../etc/passwd", "passwd"],
    ["C:\\Users\\x\\evil.exe", "evil.exe"],
    ["a<b>:c?.txt", "a_b__c_.txt"],
    [".bashrc", "bashrc"],
    ["name. . ", "name"],
    ["..", "attachment"],
    ["", "attachment"],
    ["CON.txt", "_CON.txt"],
    ["звіт за грудень.docx", "звіт за грудень.docx"],
  ])("turns %j into %j", (input, expected) => {
    expect(safeFileName(input)).toBe(expected);
  });

  it("shortens long names but keeps the extension", () => {
    const result = safeFileName(`${"x".repeat(400)}.pdf`);
    expect(result).toHaveLength(150);
    expect(result.endsWith(".pdf")).toBe(true);
  });
});

describe("classifyInline", () => {
  it("recognizes images by content", () => {
    expect(classifyInline(PNG)).toEqual({ kind: "image", mimeType: "image/png" });
    expect(classifyInline(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toMatchObject({ mimeType: "image/jpeg" });
    expect(classifyInline(Buffer.from("GIF89a..."))).toMatchObject({ mimeType: "image/gif" });
    expect(classifyInline(Buffer.from("RIFF0000WEBPVP8 "))).toMatchObject({ mimeType: "image/webp" });
  });

  it("decodes UTF-8 and UTF-16 text", () => {
    expect(classifyInline(Buffer.from("помилка\n"))).toEqual({ kind: "text", text: "помилка\n" });
    expect(classifyInline(Buffer.from("\ufefflog", "utf16le"))).toEqual({ kind: "text", text: "log" });
  });

  it("does not inline binaries, PDFs or oversized content", () => {
    expect(classifyInline(Buffer.from([0x50, 0x4b, 3, 4, 0, 0, 0xff]))).toBeUndefined();
    expect(classifyInline(PDF)).toBeUndefined();
    expect(classifyInline(Buffer.alloc(MAX_INLINE_TEXT_BYTES, "a"))).toBeDefined();
    expect(classifyInline(Buffer.alloc(MAX_INLINE_TEXT_BYTES + 1, "a"))).toBeUndefined();
    expect(classifyInline(Buffer.concat([PNG, Buffer.alloc(MAX_INLINE_IMAGE_BYTES)]))).toBeUndefined();
  });
});

describe("attachment tools", () => {
  let base: string;
  let dir: string;
  let fetchMock: FetchMock;
  let mcp: Harness;
  const ref = { businessObject: ID, publicId: "100" };

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "cherwell-files-"));
    dir = join(base, "allowed");
    await mkdir(dir);
    fetchMock = new FetchMock().install();
    mcp = await connectTools({ attachmentDirectory: new AttachmentDirectory(dir) });
  });

  afterEach(async () => {
    await mcp.close();
    vi.unstubAllGlobals();
    await rm(base, { recursive: true, force: true });
  });

  const queueAttachment = (overrides: Record<string, unknown> = {}) =>
    fetchMock.queueToken().queueJson({
      attachments: [
        { attachmentId: "att-1", attachmentFileName: "f.bin", attachmentType: "Imported", busObRecId: "rec-1", ...overrides },
      ],
    });
  const get = () => mcp.call("get_attachment", { ...ref, attachmentId: "att-1" });

  it("lists attachments compactly", async () => {
    queueAttachment({ displayText: "Screenshot", comment: "" });
    expect(await mcp.json("list_attachments", ref)).toEqual([
      { attachmentId: "att-1", name: "f.bin", displayText: "Screenshot", type: "Imported" },
    ]);
    expect(JSON.parse(fetchMock.last().body!)).toMatchObject({ busObId: ID, busObPublicId: "100" });
  });

  it("requires exactly one record reference", async () => {
    const result = await mcp.call("list_attachments", { ...ref, recId: "r" });
    expect(result.content[0].text).toContain("exactly one of recId or publicId");
    expect(fetchMock.requests).toHaveLength(0);
  });

  it("returns an image as image content", async () => {
    queueAttachment().queueBytes(PNG);
    const result = await get();
    expect(result.content[1]).toMatchObject({ type: "image", mimeType: "image/png", data: PNG.toString("base64") });
    expect(fetchMock.last().url).toContain(`attachmentid/att-1/busobid/${ID}/busobrecid/rec-1`);
    expect(await readdir(dir)).toEqual([]);
  });

  it("returns short text inline", async () => {
    queueAttachment().queueBytes(Buffer.from("line 1"));
    expect((await get()).content[1]).toMatchObject({ type: "text", text: "line 1" });
  });

  it("saves other files under a safe name without overwriting", async () => {
    await writeFile(join(dir, "evil.pdf"), "original");
    queueAttachment({ attachmentFileName: "../../evil.pdf" }).queueBytes(PDF);
    const result = await get();
    const { savedTo } = JSON.parse(result.content[0].text);
    expect(savedTo).toMatch(/evil \(1\)\.pdf$/);
    expect(await readFile(savedTo)).toEqual(PDF);
    expect(await readFile(join(dir, "evil.pdf"), "utf8")).toBe("original");
    expect(await readdir(base)).toEqual(["allowed"]);
  });

  it("explains the missing directory for files it cannot inline", async () => {
    await mcp.close();
    mcp = await connectTools();
    queueAttachment().queueBytes(PDF);
    const result = await get();
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("CHERWELL_ATTACHMENTS_DIR");
  });

  it("never opens links", async () => {
    queueAttachment({ attachmentType: "URL", displayText: "http://internal/" });
    const result = await get();
    expect(result.content[0].text).toContain("http://internal/");
    expect(fetchMock.requests).toHaveLength(2);
  });

  // Cherwell's upload call returns the attachment's file ID; the attachment itself has a different ID.
  const listWithUploaded = () =>
    fetchMock.queueJson({
      attachments: [
        { attachmentId: "att-old", attachmentFileId: "file-old", attachmentFileName: "old.png" },
        { attachmentId: "att-new", attachmentFileId: "FILE-9", attachmentFileName: "my log.bin", busObRecId: "rec-1" },
      ],
    });

  it("uploads in parts under one file ID and returns the attachment ID", async () => {
    const data = Buffer.alloc(UPLOAD_PART_BYTES + 5, 7);
    await writeFile(join(dir, "my log.bin"), data);
    fetchMock.queueToken().queueText("file-9").queueText("file-9");
    listWithUploaded();
    expect(await mcp.json("upload_attachment", { ...ref, filePath: "my log.bin", displayName: "Log" })).toEqual({
      attachmentId: "att-new",
      attachmentFileId: "file-9",
      name: "Log",
      bytes: data.length,
    });
    const [, first, second, list] = fetchMock.requests;
    expect(first.url).toContain(`filename/my%20log.bin/busobid/${ID}/publicid/100/offset/0/totalsize/${data.length}`);
    expect(first.url).not.toContain("attachmentid=");
    expect(second.url).toContain(`offset/${UPLOAD_PART_BYTES}/`);
    expect(second.url).toContain("attachmentid=file-9");
    expect(Buffer.concat([first.bytes!, second.bytes!]).equals(data)).toBe(true);
    expect(list.url).toContain("getbusinessobjectattachments");
    expect(JSON.parse(list.body!)).toMatchObject({ busObId: ID, busObPublicId: "100" });
  });

  it("returns an attachment ID that get_attachment accepts", async () => {
    await writeFile(join(dir, "small.bin"), Buffer.from([1, 2, 3]));
    fetchMock.queueToken().queueText("file-9");
    listWithUploaded();
    const { attachmentId } = await mcp.json("upload_attachment", { ...ref, filePath: "small.bin" });

    listWithUploaded().queueBytes(Buffer.from([1, 2, 3]));
    const result = await mcp.call("get_attachment", { ...ref, attachmentId });
    expect(result.isError).toBeFalsy();
    expect(fetchMock.last().url).toContain("attachmentid/att-new/");
  });

  it("still reports the upload when the attachment cannot be looked up", async () => {
    await writeFile(join(dir, "small.bin"), Buffer.from([1]));
    fetchMock.queueToken().queueText("file-9").queueJson({ attachments: [] });
    const result = await mcp.json("upload_attachment", { ...ref, filePath: "small.bin" });
    expect(result).toMatchObject({ attachmentFileId: "file-9", bytes: 1 });
    expect(result.attachmentId).toBeUndefined();
    expect(result.note).toContain("list_attachments");
  });

  it("mentions the partial attachment when a later part fails", async () => {
    await writeFile(join(dir, "big.bin"), Buffer.alloc(UPLOAD_PART_BYTES + 5));
    fetchMock.queueToken().queueText("file-9").queueText("disk full", 500);
    const result = await mcp.call("upload_attachment", { ...ref, filePath: "big.bin" });
    expect(result.content[0].text).toMatch(/incomplete attachment \(file ID file-9\).*list_attachments.*disk full/s);
  });

  it("refuses to upload anything outside the directory", async () => {
    const secret = join(base, "secret.txt");
    await writeFile(secret, "key");
    await mkdir(join(base, "allowed-sibling"));
    await writeFile(join(base, "allowed-sibling", "x.txt"), "key");
    // A directory junction needs no special privileges on Windows, unlike a file symlink.
    await symlink(dirname(secret), join(dir, "link"), "junction");

    for (const filePath of [secret, "../secret.txt", "../allowed-sibling/x.txt", "link/secret.txt", "."]) {
      const result = await mcp.call("upload_attachment", { ...ref, filePath });
      expect(result.isError, filePath).toBe(true);
      expect(result.content[0].text, filePath).toContain("Only files inside");
    }
    expect(fetchMock.requests).toHaveLength(0);
  });

  it("deletes an attachment", async () => {
    fetchMock.queueToken().queueText("");
    await mcp.json("delete_attachment", { ...ref, attachmentId: "att-1" });
    expect(fetchMock.last()).toMatchObject({ method: "DELETE" });
    expect(fetchMock.last().url).toContain(`removebusinessobjectattachment/attachmentid/att-1/busobid/${ID}/publicid/100`);
  });
});
