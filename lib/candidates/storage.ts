import { AVATAR_MIME_TYPES, MAX_AVATAR_SIZE, MAX_RESUME_SIZE, RESUME_MIME_TYPES, type ResumeMimeType } from "./types";

/* File rules shared by the upload UI (early feedback) and the server (authoritative). */

export const RESUME_BUCKET = "candidate-resumes";
export const AVATAR_BUCKET = "candidate-avatars";

export const RESUME_ACCEPT = ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const AVATAR_ACCEPT = "image/jpeg,image/png,image/webp";

type FileLike = { name: string; type: string; size: number };

function extension(name: string): string {
  const i = name.lastIndexOf(".");
  return i === -1 ? "" : name.slice(i + 1).toLowerCase();
}

/** Checks extension, declared MIME type and size. Returns an error message or null. */
export function checkResumeFile(file: FileLike | null): { error: string } | { type: ResumeMimeType; ext: "pdf" | "docx" } {
  if (!file || file.size === 0) return { error: "Choose a PDF or DOCX file" };
  const ext = extension(file.name);
  if (ext !== "pdf" && ext !== "docx") return { error: "Only PDF and DOCX files are supported" };
  const expected = RESUME_MIME_TYPES[ext];
  // Some browsers send an empty type for .docx; a wrong non-empty type is rejected.
  if (file.type && file.type !== expected) return { error: `The file type doesn't match a .${ext} file` };
  if (file.size > MAX_RESUME_SIZE) return { error: "Resumes must be 5 MB or smaller" };
  return { type: expected, ext };
}

export function checkAvatarFile(file: FileLike | null): { error: string } | { type: string; ext: string } {
  if (!file || file.size === 0) return { error: "Choose an image" };
  if (!(AVATAR_MIME_TYPES as readonly string[]).includes(file.type)) return { error: "Use a JPG, PNG or WebP image" };
  if (file.size > MAX_AVATAR_SIZE) return { error: "Images must be 2 MB or smaller" };
  const ext = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
  return { type: file.type, ext };
}

/** Verifies the bytes really are what the extension claims (server-side). */
export function sniffResume(bytes: Uint8Array, ext: "pdf" | "docx"): boolean {
  if (ext === "pdf") return bytes.length > 5 && String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-";
  // DOCX = ZIP container that holds word/document.xml
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  if (!isZip) return false;
  return containsAscii(bytes, "word/document.xml");
}

function containsAscii(haystack: Uint8Array, needle: string): boolean {
  const n = Array.from(needle, (c) => c.charCodeAt(0));
  outer: for (let i = 0; i <= haystack.length - n.length; i++) {
    for (let j = 0; j < n.length; j++) if (haystack[i + j] !== n[j]) continue outer;
    return true;
  }
  return false;
}

export function sniffImage(bytes: Uint8Array, type: string): boolean {
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (type === "image/webp") return String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP";
  return false;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function fileFormatLabel(type: string): string {
  return type === RESUME_MIME_TYPES.pdf ? "PDF" : type === RESUME_MIME_TYPES.docx ? "DOCX" : "File";
}
