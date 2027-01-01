import { useEffect, useRef, useState } from "react";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Loader2 } from "lucide-react";
import { API_BASE } from "@/lib/api";

GlobalWorkerOptions.workerSrc = worker;

function getAuthHeaders(url: string): Record<string, string> {
  const token = localStorage.getItem("outly_token");
  if (!token) return {};
  const targetOrigin = new URL(url, window.location.href).origin;
  const apiOrigin = new URL(API_BASE, window.location.href).origin;
  return targetOrigin === apiOrigin ? { Authorization: `Bearer ${token}` } : {};
}

interface StudioPdfCanvasProps {
  file?: File | null;
  url?: string | null;
  pageIndex: number;
  zoom: number | "fit";
  sheetClassName?: string;
  onCount: (n: number) => void;
}

/** Auto-fit crisp PDF canvas shared across Resume Vault and ATS Score. */
export default function StudioPdfCanvas({
  file,
  url,
  pageIndex,
  zoom,
  sheetClassName = "ats-paper-sheet",
  onCount,
}: StudioPdfCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || (!file && !url)) return;
    let active = true;
    let task: ReturnType<typeof getDocument> | null = null;
    setLoading(true);
    setError(false);

    async function loadAndDraw() {
      let buffer: ArrayBuffer;
      if (file) {
        buffer = await file.arrayBuffer();
      } else if (url) {
        const res = await fetch(url, {
          headers: getAuthHeaders(url),
          credentials: "include",
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        buffer = await res.arrayBuffer();
      } else {
        return;
      }
      if (!active) return;

      task = getDocument({ data: buffer });
      const doc = await task.promise;
      if (!active || !host) return;
      onCount(doc.numPages);

      const idx = Math.min(pageIndex, doc.numPages - 1);
      const page = await doc.getPage(idx + 1);
      if (!active || !host) return;

      const unscaled = page.getViewport({ scale: 1 });
      const renderViewport = page.getViewport({ scale: 2 });

      const desk = host.parentElement;
      const availW = Math.max(260, (desk?.clientWidth ?? 600) - 36);
      const availH = Math.max(340, (desk?.clientHeight ?? 640) - 28);
      const fitWidth = Math.min(availW, Math.round(availH * (unscaled.width / unscaled.height)));
      const baseWidth = Math.min(availW, 740);

      const canvas = document.createElement("canvas");
      canvas.width = renderViewport.width;
      canvas.height = renderViewport.height;
      canvas.className = "block w-full h-auto";
      canvas.setAttribute("aria-label", `Resume page ${idx + 1}`);

      const frame = document.createElement("div");
      frame.className = sheetClassName;
      if (zoom === "fit") {
        frame.style.width = `${fitWidth}px`;
      } else {
        frame.style.width = `${Math.round(baseWidth * zoom)}px`;
        frame.style.flexShrink = "0";
      }
      frame.append(canvas);
      host.replaceChildren(frame);

      await page.render({ canvas, viewport: renderViewport }).promise;
      if (active) setLoading(false);
    }

    loadAndDraw().catch(() => {
      if (active) {
        setError(true);
        setLoading(false);
      }
    });

    return () => {
      active = false;
      host.replaceChildren();
      if (task) void task.destroy();
    };
  }, [file, url, pageIndex, zoom, sheetClassName, onCount]);

  if (error) {
    return (
      <div className="p-8 text-center text-[12.5px] text-red-600">
        Unable to preview this PDF document.
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col items-center">
      {loading && (
        <div className="py-12 flex items-center gap-2 text-[12px] text-zinc-500">
          <Loader2 size={14} className="animate-spin text-[#0f766e]" />
          <span>Rendering document…</span>
        </div>
      )}
      <div ref={hostRef} className={`w-full flex justify-center ${loading ? "hidden" : ""}`} />
    </div>
  );
}
