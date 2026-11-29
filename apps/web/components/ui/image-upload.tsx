"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import Image from "next/image";
import { Check, ImageIcon, Loader2, TriangleAlert, X } from "lucide-react";
import { IMAGE_TYPES, openImage } from "@/lib/read-case-image";
import { recognizeImage } from "@/lib/recognize-image";
import type { ImageAttachment } from "@/types";

export const MAX_CASE_IMAGES = 4;
interface Props {
  limit: number;
  images: ImageAttachment[];
  picker: RefObject<HTMLInputElement>;
  onChange: Dispatch<SetStateAction<ImageAttachment[]>>;
  onImporting: (importing: boolean) => void;
  onEditText: (id: string, text: string) => void;
  disabled: boolean;
}

export function ImageUpload({ images, picker, onChange, onImporting, onEditText, disabled, limit }: Props) {
  const [uploadError, setUploadError] = useState("");
  const [preview, setPreview] = useState<ImageAttachment>();
  const dialog = useRef<HTMLDialogElement>(null);
  const importing = useRef(false);

  const read = useCallback(async (image: ImageAttachment) => {
    let text = "";
    try { text = await recognizeImage(image.base64); } catch { /* The retry and typing options stay available. */ }
    onChange((current) => current.map((item) => item.id === image.id
      ? { ...item, ocrText: text, ocrStatus: text ? "done" : "error" }
      : item));
  }, [onChange]);

  const addFiles = useCallback(async (files: File[]) => {
    if (!files.length || disabled || importing.current) return;
    const remaining = limit - images.length;
    if (remaining <= 0) return;
    importing.current = true;
    onImporting(true);
    setUploadError("");
    try {
      const added: ImageAttachment[] = [];
      for (const file of files.slice(0, remaining)) {
        try { added.push(await openImage(file)); } catch { /* Report the rejected count below. */ }
      }
      const rejected = Math.min(files.length, remaining) - added.length;
      if (rejected) setUploadError(`${rejected} 张照片打不开或太大。可以截一张图再选。`);
      else if (files.length > remaining) setUploadError(`本次还能加入 ${remaining} 张照片，其余照片未加入。`);
      if (added.length) onChange((current) => [...current, ...added]);
      for (const item of added) await read(item);
    } finally {
      importing.current = false;
      onImporting(false);
    }
  }, [disabled, images.length, limit, onChange, onImporting, read]);

  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      if (disabled || importing.current || images.length >= limit) return;
      const files = Array.from(event.clipboardData?.files ?? []).filter((file) => IMAGE_TYPES.has(file.type));
      if (!files.length) return;
      event.preventDefault();
      void addFiles(files);
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [addFiles, disabled, images.length, limit]);

  return (
    <>
      <input ref={picker} type="file" accept={Array.from(IMAGE_TYPES).join(",")} multiple hidden disabled={disabled}
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          void addFiles(files);
        }} />
      {uploadError && <p className="care-error" role="alert">{uploadError}</p>}
      {images.length > 0 && <ul className="care-evidence-list" aria-label="选好的照片">
        {images.map((image) => (
          <li className="care-evidence" key={image.id}>
            <div className="care-evidence-row">
              <button type="button" className="care-photo-thumb" aria-label={`查看照片 ${image.fileName}`}
                onClick={() => { setPreview(image); dialog.current?.showModal(); }}>
                <Image src={image.base64} alt="" fill unoptimized sizes="60px" />
              </button>
              <div className="min-w-0">
                <p className="care-evidence-name">{image.fileName}</p>
                <p className="care-evidence-status" role="status">
                  {image.ocrStatus === "loading" ? <><Loader2 className="animate-spin" aria-hidden="true" /> 正在读照片</>
                    : image.ocrStatus === "done" ? <><Check aria-hidden="true" /> 已读出文字</>
                    : <><TriangleAlert aria-hidden="true" /> 没读清文字</>}
                </p>
              </div>
              <button type="button" className="care-icon-button" disabled={disabled} aria-label={`移除照片 ${image.fileName}`}
                onClick={() => onChange((current) => current.filter(({ id }) => id !== image.id))}>
                <X aria-hidden="true" />
              </button>
            </div>
            {image.ocrStatus === "error" && <button type="button" className="care-text-button" disabled={disabled || importing.current}
              onClick={() => {
                onChange((current) => current.map((item) => item.id === image.id ? { ...item, ocrStatus: "loading" } : item));
                void read(image);
              }}>再读一次</button>}
            {image.ocrStatus === "done" && <details>
              <summary>看看读出的文字</summary>
              <label className="block">
                <span className="sr-only">照片识别出的文字</span>
                <textarea className="workspace-input mt-2 resize-y" rows={3} maxLength={20000} value={image.ocrText}
                  disabled={disabled} onChange={(event) => onEditText(image.id, event.target.value)} />
              </label>
            </details>}
          </li>
        ))}
      </ul>}
      <dialog ref={dialog} className="care-photo-dialog" aria-label="照片预览" onClose={() => setPreview(undefined)}
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        {preview && <>
          <button type="button" className="care-text-button" autoFocus onClick={() => dialog.current?.close()}><X aria-hidden="true" /> 关闭照片</button>
          <Image src={preview.base64} alt={preview.fileName} width={preview.width ?? 800} height={preview.height ?? 600} unoptimized />
        </>}
      </dialog>
    </>
  );
}
