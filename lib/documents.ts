import { inflateRawSync } from "node:zlib";
import { RequestError } from "./api";
import { MAX_FILE, MAX_IMAGE } from "./contracts";
import { describeImage } from "./gemini";

export function imageType(bytes: Buffer) {
  if (bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  throw new RequestError("Choose a JPG, PNG, or WebP image.", 415);
}

export async function extractImage(file: File) {
  if (!file.size || file.size > MAX_IMAGE) throw new RequestError("The compressed image must be under 850 KB.", 413);
  const bytes = Buffer.from(await file.arrayBuffer());
  try { return await describeImage(bytes, imageType(bytes)); }
  finally { bytes.fill(0); }
}

export async function extractFile(file: File) {
  if (!file.size || file.size > MAX_FILE) throw new RequestError("Choose a file under 4 MB.", 413);
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (extension === "jpg" || extension === "jpeg" || extension === "png" || extension === "webp") {
    return { kind: "image", text: await extractImage(file) };
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  try {
    if (extension === "pdf" && bytes.toString("ascii", 0, 1024).includes("%PDF-")) {
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: new Uint8Array(bytes) });
      try {
        const { total } = await parser.getInfo();
        if (total > 150) throw new RequestError("Split this PDF into files of 150 pages or fewer.", 413);
        return { kind: "pdf", text: (await parser.getText()).text };
      } finally {
        await parser.destroy();
      }
    }
    if (extension === "docx" && bytes.toString("hex", 0, 4) === "504b0304") {
      validateDocxSize(bytes);
      const { default: mammoth } = await import("mammoth");
      return { kind: "docx", text: (await mammoth.extractRawText({ buffer: bytes })).value };
    }
    if (extension === "txt") {
      const encoding = bytes[0] === 255 && bytes[1] === 254 ? "utf-16le"
        : bytes[0] === 254 && bytes[1] === 255 ? "utf-16be" : "utf-8";
      const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
      if (text.includes("\u0000")) throw new RequestError("Choose a plain text file.", 415);
      return { kind: "txt", text };
    }
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError("This file could not be read. Check its format and permissions.", 422);
  } finally {
    bytes.fill(0);
  }
  throw new RequestError("Choose a valid PDF, DOCX, TXT, JPG, PNG, or WebP file.", 415);
}

function validateDocxSize(bytes: Buffer) {
  const footer = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (footer < 0 || footer + 22 > bytes.length) throw new RequestError("Invalid DOCX archive.", 422);
  const entries = bytes.readUInt16LE(footer + 10);
  let offset = bytes.readUInt32LE(footer + 16);
  let expanded = 0;
  if (entries > 1024) throw new RequestError("This DOCX contains too many files.", 413);
  for (let index = 0; index < entries; index++) {
    if (offset + 46 > footer || bytes.readUInt32LE(offset) !== 0x02014b50) {
      throw new RequestError("Invalid DOCX archive.", 422);
    }
    const method = bytes.readUInt16LE(offset + 10);
    const compressedSize = bytes.readUInt32LE(offset + 20);
    const expandedSize = bytes.readUInt32LE(offset + 24);
    const local = bytes.readUInt32LE(offset + 42);
    expanded += expandedSize;
    if (expanded > 24_000_000) throw new RequestError("The expanded DOCX is too large.", 413);
    if (local + 30 > offset || bytes.readUInt32LE(local) !== 0x04034b50 ||
        (bytes.readUInt16LE(offset + 8) & 1) || (method !== 0 && method !== 8)) {
      throw new RequestError("Invalid or encrypted DOCX archive.", 422);
    }
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    if (start + compressedSize > offset) throw new RequestError("Invalid DOCX archive.", 422);
    const actualSize = method === 0 ? compressedSize
      : inflateRawSync(bytes.subarray(start, start + compressedSize), { maxOutputLength: expandedSize + 1 }).length;
    if (actualSize !== expandedSize) throw new RequestError("Invalid DOCX archive size.", 422);
    offset += 46 + bytes.readUInt16LE(offset + 28) + bytes.readUInt16LE(offset + 30) + bytes.readUInt16LE(offset + 32);
  }
}

export function chunkText(text: string) {
  const characters = Array.from(text.replaceAll("\u0000", "").replace(/\r\n?/g, "\n").replace(/[\t ]+/g, " ").replace(/\n{3,}/g, "\n\n").trim());
  if (!characters.length) throw new RequestError("No selectable text was found. For scans, upload an image or add a note.", 422);
  if (characters.length > 240_000) throw new RequestError("Split this source into files with fewer than 240,000 text characters.", 413);
  const chunks: string[] = [];
  for (let start = 0; start < characters.length;) {
    let end = Math.min(start + 1400, characters.length);
    if (end < characters.length) {
      while (end > start + 1050 && !/\s/u.test(characters[end])) end--;
      if (end === start + 1050) end = start + 1400;
    }
    const content = characters.slice(start, end).join("").trim();
    if (content) chunks.push(content);
    if (end === characters.length) break;
    start = end - 120;
  }
  return chunks;
}
