import type { CaseEvidence, ImageAttachment } from "@/types";

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

export async function readDocumentText(file: File, allowScannedPdf = false): Promise<string> {
  if (file.size > MAX_DOCUMENT_BYTES) throw new Error("请选择小于 5 MB 的文件。");
  const name = file.name.toLowerCase();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    const reader = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
    try {
      const pdf = await reader.promise;
      const pages: string[] = [];
      for (let index = 1; index <= Math.min(pdf.numPages, 60); index++) {
        const page = await pdf.getPage(index);
        const content = await page.getTextContent();
        pages.push(content.items.map((item) => "str" in item ? item.str : "").join(" "));
      }
      const text = pages.join("\n").trim().slice(0, 20000);
      if (!text && !allowScannedPdf) throw new Error("这份 PDF 暂未提取到文本。请上传相关页的截图，或手动粘贴关键条款。");
      return text;
    } finally {
      await reader.destroy();
    }
  }

  if (!/\.(?:txt|md|csv)$/.test(name) && file.type !== "text/plain") {
    throw new Error("请选择 PDF、TXT、Markdown 或 CSV 文件。");
  }
  const content = (await file.text()).trim().slice(0, 20000);
  if (!content) throw new Error("文件内容为空。");
  return content;
}

export function retainDocument(file: File): Promise<string> {
  if (file.size > MAX_DOCUMENT_BYTES) return Promise.reject(new Error("请选择小于 5 MB 的文件。"));
  const mediaType = /\.pdf$/i.test(file.name) || file.type === "application/pdf" ? "application/pdf" : "text/plain";
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("无法保存原始文件。"));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file.slice(0, file.size, mediaType));
  });
}

export async function readCaseDocument(file: File, options: { allowScannedPdf?: boolean } = {}): Promise<CaseEvidence> {
  const [text, original] = await Promise.all([readDocumentText(file, options.allowScannedPdf), retainDocument(file)]);
  return { id: crypto.randomUUID(), name: file.name.slice(0, 255), type: "document", text, original };
}

export function imageEvidence(image: ImageAttachment): CaseEvidence {
  return { id: image.id, name: image.fileName.slice(0, 255), type: "image", text: image.ocrText, preview: image.base64 };
}
