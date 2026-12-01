import { PDFDocument } from "pdf-lib";

export async function slicePdfToPageRange(bytes: Uint8Array, start: number, end: number) {
  const source = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pageCount = source.getPageCount();
  if (pageCount < 1) {
    throw new Error("This PDF has no pages. Upload the declarations pages or enter the claim by hand.");
  }
  if (start > pageCount) {
    throw new Error(`This PDF has ${pageCount} page${pageCount === 1 ? "" : "s"}. Choose a range inside that length.`);
  }

  const usedStart = start;
  const usedEnd = Math.min(end, pageCount);
  if (usedStart === 1 && usedEnd === pageCount) {
    return { bytes, pageCount, usedStart, usedEnd };
  }

  const output = await PDFDocument.create();
  const indexes = Array.from({ length: usedEnd - usedStart + 1 }, (_, index) => usedStart - 1 + index);
  const pages = await output.copyPages(source, indexes);
  for (const page of pages) output.addPage(page);
  const saved = await output.save();
  return { bytes: new Uint8Array(saved), pageCount, usedStart, usedEnd };
}
