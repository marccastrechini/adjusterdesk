import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { resolveUploadsDir } from "./env";

const blockedUploadExtensions = new Set([
  ".app",
  ".appimage",
  ".bat",
  ".cmd",
  ".com",
  ".cpl",
  ".exe",
  ".jar",
  ".js",
  ".jse",
  ".lnk",
  ".msi",
  ".msc",
  ".ps1",
  ".psm1",
  ".reg",
  ".scr",
  ".sh",
  ".vbe",
  ".vbs",
  ".wsf",
  ".wsh",
]);

export const maxUploadSizeBytes = 25 * 1024 * 1024;

function getUploadsDir() {
  return resolveUploadsDir();
}

function getUploadRoot() {
  return path.join(process.cwd(), getUploadsDir());
}

function getUploadPrefix() {
  return `${getUploadsDir().replaceAll("\\", "/")}/`;
}

function extensionFromName(fileName: string) {
  const normalized = fileName.trim().toLowerCase();
  const index = normalized.lastIndexOf(".");
  if (index <= 0) return "";
  return normalized.slice(index);
}

export function cleanFileName(fileName: string) {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, "-").replace(/-+/g, "-");
}

export function validateUploadFile(file: File) {
  if (file.size <= 0) return "Choose a file to upload.";
  if (file.size > maxUploadSizeBytes) return "File is too large. Use a file up to 25 MB.";

  const extension = extensionFromName(file.name);
  if (extension && blockedUploadExtensions.has(extension)) {
    return "That file type is not allowed for upload.";
  }

  return undefined;
}

export function resolveStoredUploadPath(filePath: string) {
  const normalized = filePath.replaceAll("\\", "/");
  const uploadPrefix = getUploadPrefix();
  if (!normalized.startsWith(uploadPrefix)) return undefined;

  const absolutePath = path.resolve(process.cwd(), normalized);
  const rootPath = path.resolve(getUploadRoot());
  const withinRoot = absolutePath === rootPath || absolutePath.startsWith(`${rootPath}${path.sep}`);
  if (!withinRoot) return undefined;

  return absolutePath;
}

export async function storedUploadExists(filePath?: string | null) {
  if (!filePath) return false;
  const absolutePath = resolveStoredUploadPath(filePath);
  if (!absolutePath) return false;

  try {
    await access(absolutePath);
    return true;
  } catch {
    return false;
  }
}

async function writeUpload(fileName: string, mimeType: string, bytes: Uint8Array) {
  const uploadRoot = getUploadRoot();
  await mkdir(uploadRoot, { recursive: true });

  const safeName = cleanFileName(fileName || "upload.bin") || "upload.bin";
  const storedName = `${Date.now()}-${safeName}`;
  const absolutePath = path.join(uploadRoot, storedName);
  await writeFile(absolutePath, bytes);

  return {
    fileName: fileName || safeName,
    filePath: path.join(getUploadsDir(), storedName).replaceAll("\\", "/"),
    mimeType: mimeType || "application/octet-stream",
    sizeBytes: bytes.byteLength,
  };
}

export async function saveUploadedFile(file: File) {
  const fileError = validateUploadFile(file);
  if (fileError) throw new Error(fileError);
  return writeUpload(file.name, file.type || "application/octet-stream", new Uint8Array(await file.arrayBuffer()));
}

export async function saveUploadBuffer(input: { fileName: string; mimeType: string; bytes: Uint8Array }) {
  const file = new File([Buffer.from(input.bytes)], input.fileName || "upload.bin", { type: input.mimeType });
  const fileError = validateUploadFile(file);
  if (fileError) throw new Error(fileError);
  return writeUpload(input.fileName, input.mimeType, input.bytes);
}
