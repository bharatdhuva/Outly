import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { m } from "motion/react";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  Maximize2,
  RefreshCw,
  Redo2,
  RotateCcw,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import StudioEmptyIllustration from "@/components/StudioEmptyIllustration";

import "./PdfReview.css";

GlobalWorkerOptions.workerSrc = worker;

type Highlight = { term?: string; page: number; marks: [number, number, number, number][] };

type SuggestionItem = {
  id: string;
  original: string;
  text: string;
  reason: string;
  page?: number;
  section?: string;
};

type ChoiceItem = {
  id: string;
  text: string;
  status: "pending" | "accepted" | "rejected";
};

type KeywordLocation = { page: number; section: string; snippet: string };

type IncludedKeyword = {
  term: string;
  category: string;
  target_section: string;
  in_original?: boolean;
  evidence?: string;
  locations: KeywordLocation[];
};

type MissingSupportedKeyword = {
  term: string;
  category: string;
  target_section: string;
  reason: string;
};

type UnsupportedRequirement = {
  term: string;
  category: string;
  reason: string;
};

type CoverageReport = {
  total_relevant_keywords: number;
  total_supported_keywords: number;
  supported_included_count: number;
  supported_missing_count: number;
  unsupported_count: number;
  coverage_percent: number;
  included_keywords: IncludedKeyword[];
  missing_supported_keywords: MissingSupportedKeyword[];
  unsupported_requirements: UnsupportedRequirement[];
};

type Comparison = {
  status: "refresh" | "processing" | "failed" | "ready";
  error?: string;
  canRetry?: boolean;
  pdf: string;
  jd: string;
  name?: string;
  jobTitle?: string;
  companyName?: string;
  revision?: number;
  suggestions?: SuggestionItem[];
  choices?: ChoiceItem[];
  keywords: Highlight[];
  highlights: Highlight[];
  coverage?: CoverageReport | null;
  before?: number | null;
  after?: number | null;
};

type InspectorTab = "suggestions" | "ats" | "jd";
type MobilePane = "document" | "inspector";
type CategoryFilter = "all" | "technical" | "soft" | "responsibility" | "qualification";
type DiffToken = { type: "equal" | "del" | "ins"; value: string };

const bytes = (data: string) => Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
const noHighlights: Highlight[] = [];

function mapCategoryBucket(cat: string): CategoryFilter {
  if (cat === "soft_skill") return "soft";
  if (cat === "responsibility") return "responsibility";
  if (cat === "preferred" || cat === "domain") return "qualification";
  return "technical";
}

/** Word-level LCS diff between original resume line and tailored suggestion. */
function computeWordDiff(original: string, suggested: string): DiffToken[] {
  const a = original.split(/(\s+)/).filter(Boolean);
  const b = suggested.split(/(\s+)/).filter(Boolean);
  const m = a.length;
  const n = b.length;

  // Fallback for unusually long paragraphs to avoid heavy DP matrix
  if (m * n > 24000) {
    return [
      { type: "del", value: original },
      { type: "equal", value: " " },
      { type: "ins", value: suggested },
    ];
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const tokens: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      tokens.push({ type: "equal", value: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      tokens.push({ type: "del", value: a[i] });
      i++;
    } else {
      tokens.push({ type: "ins", value: b[j] });
      j++;
    }
  }
  while (i < m) tokens.push({ type: "del", value: a[i++] });
  while (j < n) tokens.push({ type: "ins", value: b[j++] });

  // Coalesce adjacent tokens of the same type for clean inline spans
  const merged: DiffToken[] = [];
  for (const t of tokens) {
    const last = merged[merged.length - 1];
    if (last && last.type === t.type) {
      last.value += t.value;
    } else {
      merged.push({ ...t });
    }
  }
  return merged;
}

function Pager({
  page,
  total,
  onChange,
  label,
}: {
  page: number;
  total: number;
  onChange: (n: number) => void;
  label: string;
}) {
  if (total <= 1) return null;
  return (
    <div className="inline-flex items-center gap-0.5 text-[12px] tabular-nums text-[var(--st-ink-3)]">
      <button
        type="button"
        className="studio-btn studio-btn-ghost px-1.5 h-7"
        disabled={!page}
        onClick={() => onChange(page - 1)}
        aria-label={"Previous " + label + " page"}
      >
        <ChevronLeft size={14} />
      </button>
      <span className="px-1.5 font-medium text-[var(--st-ink-2)]">
        {page + 1} / {total}
      </span>
      <button
        type="button"
        className="studio-btn studio-btn-ghost px-1.5 h-7"
        disabled={page >= total - 1}
        onClick={() => onChange(page + 1)}
        aria-label={"Next " + label + " page"}
      >
        <ChevronRight size={14} />
      </button>
    </div>
  );
}

function PdfCanvas({
  data,
  highlights = noHighlights,
  keywords = noHighlights,
  pageIndex,
  zoom,
  showHighlights,
  onCount,
}: {
  data: string;
  highlights?: Highlight[];
  keywords?: Highlight[];
  pageIndex: number;
  zoom: number | "fit";
  showHighlights: boolean;
  onCount?: (count: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const root = host.current;
    if (!root) return;
    const task = getDocument({ data: bytes(data) });
    let active = true;
    setError(false);

    async function draw() {
      const doc = await task.promise;
      if (!active || !root) return;
      onCount?.(doc.numPages);
      const i = Math.min(pageIndex, doc.numPages - 1);
      const page = await doc.getPage(i + 1);
      if (!active || !root) return;
      const unscaled = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.className = "block w-full h-auto";
      canvas.setAttribute("aria-label", "Page " + (i + 1));

      const desk = root.parentElement;
      const availW = Math.max(260, (desk?.clientWidth ?? 740) - 44);
      const availH = Math.max(360, (desk?.clientHeight ?? 760) - 44);
      const fitWidth = Math.min(availW, Math.round(availH * (unscaled.width / unscaled.height)));
      const baseWidth = Math.min(availW, 740);

      const frame = document.createElement("div");
      frame.className = "studio-paper-sheet";
      if (zoom === "fit") {
        frame.style.width = `${fitWidth}px`;
      } else {
        frame.style.width = `${Math.round(baseWidth * zoom)}px`;
        frame.style.flexShrink = "0";
      }
      frame.append(canvas);
      root.replaceChildren(frame);
      await page.render({ canvas, viewport }).promise;
      if (!active) return;

      if (showHighlights) {
        for (const change of [...highlights, ...keywords].filter((c) => c.page === i)) {
          for (const [x, y, w, h] of change.marks) {
            const mark = document.createElement("mark");
            mark.setAttribute("aria-hidden", "true");
            if (change.term) {
              mark.dataset.keyword = change.term;
              const edited = highlights.some(
                (edit) =>
                  edit.page === i &&
                  edit.marks.some(([a, b, c, d]) => x < a + c && x + w > a && y + h / 2 > b && y + h / 2 < b + d)
              );
              mark.className =
                "absolute pointer-events-none mix-blend-multiply " +
                (edited ? "bg-transparent border-b-2 border-[#0f766e]" : "rounded-[2px] bg-[#99f6e4]/55");
            } else {
              mark.dataset.edit = "true";
              mark.className = "pointer-events-none absolute rounded-[2px] bg-amber-200/55 mix-blend-multiply";
            }
            Object.assign(mark.style, {
              left: x * 100 + "%",
              top: y * 100 + "%",
              width: w * 100 + "%",
              height: h * 100 + "%",
            });
            frame.append(mark);
          }
        }
      }
    }

    draw().catch(() => {
      if (active) setError(true);
    });
    return () => {
      active = false;
      root?.replaceChildren();
      void task.destroy();
    };
  }, [data, highlights, keywords, pageIndex, zoom, showHighlights, onCount]);

  return (
    <>
      {error && (
        <p role="alert" className="text-xs text-red-600 p-4">
          Could not render this PDF document.
        </p>
      )}
      <div ref={host} className="w-full flex justify-center" />
    </>
  );
}

function downloadPdf(pdf: string, label?: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([bytes(pdf)], { type: "application/pdf" }));
  const slug = (label || "outly-tailored")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  link.download = `${slug || "outly-tailored"}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

export default function PdfReview({ id }: { id: string }) {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [mobilePane, setMobilePane] = useState<MobilePane>("document");
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("suggestions");

  const [pdfPage, setPdfPage] = useState(0);
  const [pdfCount, setPdfCount] = useState(1);
  const [zoom, setZoom] = useState<number | "fit">(1);
  const [showOriginal, setShowOriginal] = useState(false);
  const [showHighlights, setShowHighlights] = useState(true);

  const [sectionFilter, setSectionFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "accepted" | "rejected">("all");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");

  const [row, setRow] = useState<Comparison>();
  const [originalPdf, setOriginalPdf] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Human-in-the-loop choices + Undo/Redo stack
  const [choices, setChoices] = useState<ChoiceItem[]>([]);
  const [savedChoicesJson, setSavedChoicesJson] = useState("[]");
  const [undoStack, setUndoStack] = useState<ChoiceItem[][]>([]);
  const [redoStack, setRedoStack] = useState<ChoiceItem[][]>([]);

  // Inline editing & single-line regeneration
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);

  const path = "/ats/reviews/" + encodeURIComponent(id);

  useEffect(() => {
    let active = true;
    let timer: number;
    let requestedRefresh = false;

    async function poll() {
      try {
        const data = await fetchApi<Comparison>(path + "/comparison");
        if (!active) return;
        if (data.status === "refresh") {
          if (requestedRefresh) throw new Error("Unable to refresh the saved comparison.");
          requestedRefresh = true;
          await fetchApi(path + "/refresh", { method: "POST" });
          if (active) timer = window.setTimeout(poll, 500);
          return;
        }
        if (data.status === "processing") {
          timer = window.setTimeout(poll, 2000);
          return;
        }
        if (data.status === "ready") {
          const source = await fetchApi<{ source: string }>(path + "?original=1");
          if (!active) return;
          setOriginalPdf(source.source);
          const initialChoices = data.choices || [];
          setChoices(initialChoices);
          setSavedChoicesJson(JSON.stringify(initialChoices));
          setUndoStack([]);
          setRedoStack([]);
        }
        setRow(data);
      } catch (e) {
        if (active) setError(String(e));
      }
    }
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [path, attempt]);

  const commitChoices = useCallback(
    (next: ChoiceItem[]) => {
      setUndoStack((prev) => [...prev.slice(-24), choices]);
      setRedoStack([]);
      setChoices(next);
    },
    [choices]
  );

  const handleUndo = useCallback(() => {
    if (!undoStack.length) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, choices]);
    setChoices(prev);
  }, [undoStack, choices]);

  const handleRedo = useCallback(() => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, choices]);
    setChoices(next);
  }, [redoStack, choices]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !editingId) {
        if (e.shiftKey) {
          e.preventDefault();
          handleRedo();
        } else {
          e.preventDefault();
          handleUndo();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo, editingId]);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(choices) !== savedChoicesJson,
    [choices, savedChoicesJson]
  );

  async function applyAndRebuild(nextChoices?: ChoiceItem[]) {
    if (!row || typeof row.revision !== "number") return;
    const payloadChoices = nextChoices || choices;
    setRebuilding(true);
    try {
      const updated = await fetchApi<any>(path, {
        method: "PUT",
        body: JSON.stringify({ revision: row.revision, choices: payloadChoices }),
      });
      const refreshedChoices = updated.choices || payloadChoices;
      setChoices(refreshedChoices);
      setSavedChoicesJson(JSON.stringify(refreshedChoices));
      setRow((prev) =>
        prev
          ? {
              ...prev,
              revision: updated.revision,
              pdf: updated.result?.pdf ?? prev.pdf,
              highlights: updated.result?.changes ?? prev.highlights,
              keywords: updated.result?.keywords ?? prev.keywords,
              coverage: updated.result?.coverage ?? prev.coverage,
              before: updated.result?.before ?? prev.before,
              after: updated.result?.after ?? prev.after,
            }
          : prev
      );
      toast({ title: "PDF rebuilt", description: "Preview, ATS score, and keyword coverage updated." });
    } catch (e: any) {
      toast({
        variant: "destructive",
        title: "Rebuild failed",
        description: e?.message || "Line may exceed layout space. Shorten slightly and retry.",
      });
    } finally {
      setRebuilding(false);
    }
  }

  async function regenerateSingle(sugg: SuggestionItem, currentChoice?: ChoiceItem) {
    setRegeneratingId(sugg.id);
    try {
      const res = await fetchApi<{ text: string; reason: string }>(path + "/regenerate-suggestion", {
        method: "POST",
        body: JSON.stringify({
          original: sugg.original,
          current: currentChoice?.text || sugg.text,
          section: sugg.section || "experience",
        }),
      });
      const next = choices.map((c) =>
        c.id === sugg.id ? { ...c, text: res.text, status: "pending" as const } : c
      );
      commitChoices(next);
      setRow((prev) =>
        prev && prev.suggestions
          ? {
              ...prev,
              suggestions: prev.suggestions.map((s) =>
                s.id === sugg.id ? { ...s, text: res.text, reason: res.reason || s.reason } : s
              ),
            }
          : prev
      );
      toast({ title: "Suggestion regenerated", description: "Review the revised phrasing below." });
    } catch (e: any) {
      toast({
        variant: "destructive",
        title: "Regeneration failed",
        description: e?.message || "Please try again.",
      });
    } finally {
      setRegeneratingId(null);
    }
  }

  async function retryLayout() {
    setBusy(true);
    setError("");
    try {
      await fetchApi(path + "/retry", { method: "POST" });
      setRow(undefined);
      setAttempt((n) => n + 1);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  function jumpToKeyword(term: string, page?: number) {
    if (typeof page === "number") {
      setPdfPage(Math.max(0, page - 1));
    }
    setShowOriginal(false);
    setMobilePane("document");
    const key = term.toLowerCase();
    window.setTimeout(() => {
      document.querySelectorAll<HTMLElement>("mark[data-keyword]").forEach((mark) => {
        if (mark.dataset.keyword === key) {
          mark.animate([{ outline: "2px solid #0f766e" }, { outline: "2px solid transparent" }], {
            duration: 1800,
          });
        }
      });
    }, 220);
  }

  const choiceById = useMemo(() => new Map(choices.map((c) => [c.id, c])), [choices]);

  const sectionsAvailable = useMemo(() => {
    const set = new Set<string>();
    (row?.suggestions || []).forEach((s) => {
      if (s.section) set.add(s.section);
    });
    return ["all", ...Array.from(set)];
  }, [row?.suggestions]);

  const filteredSuggestions = useMemo(() => {
    return (row?.suggestions || []).filter((s) => {
      if (sectionFilter !== "all" && (s.section || "other") !== sectionFilter) return false;
      const ch = choiceById.get(s.id);
      const st = ch?.status || "pending";
      if (statusFilter !== "all" && st !== statusFilter) return false;
      return true;
    });
  }, [row?.suggestions, sectionFilter, statusFilter, choiceById]);

  const jdHighlightedParts = useMemo(() => {
    if (!row?.jd) return [];
    const terms = [...new Set((row.keywords || []).map((k) => k.term).filter(Boolean))]
      .sort((a, b) => b.length - a.length)
      .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (!terms.length) return [row.jd];
    return row.jd.split(new RegExp("(?<![\\w+#])(" + terms.join("|") + ")(?![\\w+#])", "gi"));
  }, [row?.jd, row?.keywords]);

  const categorizedAts = useMemo(() => {
    const cov = row?.coverage;
    if (!cov) return null;
    const matchCat = (cat: string) => categoryFilter === "all" || mapCategoryBucket(cat) === categoryFilter;
    const included = cov.included_keywords.filter((k) => matchCat(k.category));
    const matchedDirect = included.filter((k) => k.in_original !== false);
    const surfacedTailoring = included.filter((k) => k.in_original === false);
    const supportedMissing = cov.missing_supported_keywords.filter((k) => matchCat(k.category));
    const unsupported = cov.unsupported_requirements.filter((k) => matchCat(k.category));
    return { cov, matchedDirect, surfacedTailoring, supportedMissing, unsupported };
  }, [row?.coverage, categoryFilter]);

  if (error) {
    return (
      <div className="outly-studio items-center justify-center p-8">
        <div className="max-w-md w-full text-center space-y-3">
          <p className="text-[13px] text-red-600 font-medium" role="alert">
            {error}
          </p>
          <button type="button" className="studio-btn" onClick={() => navigate("/resume-tailor")}>
            Back to Tailor
          </button>
        </div>
      </div>
    );
  }

  if (row?.canRetry) {
    return (
      <div className="outly-studio items-center justify-center p-8">
        <div className="max-w-md w-full text-center space-y-3">
          <p className="text-[13px] text-[var(--st-ink-2)]">
            This review needs a layout pass before opening in the studio.
          </p>
          <button type="button" className="studio-btn studio-btn-primary" disabled={busy} onClick={retryLayout}>
            {busy ? "Retrying…" : "Retry PDF analysis"}
          </button>
        </div>
      </div>
    );
  }

  if (row?.status === "failed") {
    return (
      <div className="outly-studio items-center justify-center p-8">
        <div className="max-w-md w-full text-center space-y-3">
          <p className="text-[13px] text-red-600 font-medium" role="alert">
            {row.error}
          </p>
          <button type="button" className="studio-btn" onClick={() => navigate("/resume-tailor")}>
            Back to Tailor
          </button>
        </div>
      </div>
    );
  }

  if (!row || !originalPdf) {
    return (
      <div className="outly-studio" role="status" aria-label="Loading resume studio">
        <div className="studio-topbar">
          <div className="h-4 w-48 rounded bg-zinc-100 animate-pulse" />
          <div className="h-7 w-28 rounded bg-zinc-100 animate-pulse" />
        </div>
        <div className="studio-workspace">
          <div className="studio-doc-pane">
            <div className="studio-toolbar" />
            <div className="studio-doc-canvas">
              <div className="w-[min(100%,740px)] h-[78vh] bg-white rounded-[3px] shadow-xs animate-pulse" />
            </div>
          </div>
          <div className="studio-inspector-pane hidden lg:flex">
            <div className="studio-inspector-tabs" />
            <div className="p-5 space-y-5">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="space-y-2 pb-5 border-b border-zinc-100">
                  <div className="h-3 w-20 rounded bg-zinc-100 animate-pulse" />
                  <div className="h-4 w-full rounded bg-zinc-100 animate-pulse" />
                  <div className="h-4 w-4/5 rounded bg-zinc-100 animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const jobLabel =
    row.jobTitle && row.companyName
      ? `${row.jobTitle} · ${row.companyName}`
      : row.jobTitle || row.companyName || row.name || "Untitled role";

  const pendingCount = choices.filter((c) => c.status === "pending").length;
  const acceptedCount = choices.filter((c) => c.status === "accepted").length;
  const totalSuggestions = row.suggestions?.length || 0;

  return (
    <div className="outly-studio">
      {/* Unified Studio Header */}
      <header className="studio-topbar">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => navigate("/resume-tailor")}
            className="studio-btn studio-btn-ghost px-2"
            title="Return to Tailor setup"
          >
            <ArrowLeft size={14} />
            <span className="hidden sm:inline">Tailor</span>
          </button>

          <span className="text-[var(--st-border-strong)] select-none">/</span>

          <div className="min-w-0 flex items-center gap-2.5">
            <h1 className="text-[13px] font-semibold text-[var(--st-ink)] truncate m-0 tracking-[-0.01em]">
              {jobLabel}
            </h1>
            <span className="hidden md:inline text-[12px] text-[var(--st-ink-3)] tabular-nums shrink-0">
              {acceptedCount}/{totalSuggestions} accepted
              {row.coverage ? ` · ${row.coverage.coverage_percent}% coverage` : ""}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-[6px] border border-[var(--st-border)] bg-[var(--st-bg)] overflow-hidden">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!undoStack.length}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="h-7 w-7 flex items-center justify-center text-[var(--st-ink-3)] hover:text-[var(--st-ink)] hover:bg-[var(--st-surface)] disabled:opacity-35 cursor-pointer border-0 bg-transparent"
            >
              <Undo2 size={13} />
            </button>
            <span className="w-px h-4 bg-[var(--st-border)]" />
            <button
              type="button"
              onClick={handleRedo}
              disabled={!redoStack.length}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
              className="h-7 w-7 flex items-center justify-center text-[var(--st-ink-3)] hover:text-[var(--st-ink)] hover:bg-[var(--st-surface)] disabled:opacity-35 cursor-pointer border-0 bg-transparent"
            >
              <Redo2 size={13} />
            </button>
          </div>

          {hasUnsavedChanges && (
            <button
              type="button"
              disabled={rebuilding}
              onClick={() => applyAndRebuild()}
              className="studio-btn studio-btn-primary"
            >
              {rebuilding ? "Rebuilding…" : "Apply & Rebuild"}
            </button>
          )}

          <button
            type="button"
            onClick={() => downloadPdf(row.pdf, jobLabel)}
            className="studio-btn"
          >
            <Download size={13} />
            <span className="hidden sm:inline">Export PDF</span>
          </button>
        </div>
      </header>

      {/* Mobile View Switcher */}
      <div className="studio-mobile-tabs">
        <button
          type="button"
          onClick={() => setMobilePane("document")}
          className={`flex-1 studio-segmented-btn h-7 ${mobilePane === "document" ? "is-active" : ""}`}
        >
          Document Preview
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("inspector")}
          className={`flex-1 studio-segmented-btn h-7 ${mobilePane === "inspector" ? "is-active" : ""}`}
        >
          Inspector ({totalSuggestions})
        </button>
      </div>

      {/* Document-First Two-Panel Workspace */}
      <div className="studio-workspace">
        {/* LEFT: Primary Document Canvas */}
        <section
          aria-label="Document Preview"
          className={`studio-doc-pane ${mobilePane !== "document" ? "studio-pane-hidden-mobile" : ""}`}
        >
          <div className="studio-toolbar">
            <div className="studio-segmented" role="group" aria-label="Document version">
              <button
                type="button"
                aria-pressed={!showOriginal}
                onClick={() => setShowOriginal(false)}
                className={`studio-segmented-btn ${!showOriginal ? "is-active" : ""}`}
              >
                Tailored
              </button>
              <button
                type="button"
                aria-pressed={showOriginal}
                onClick={() => setShowOriginal(true)}
                className={`studio-segmented-btn ${showOriginal ? "is-active" : ""}`}
              >
                Original
              </button>
            </div>

            <div className="flex items-center gap-2">
              {!showOriginal && (
                <button
                  type="button"
                  aria-pressed={showHighlights}
                  onClick={() => setShowHighlights((v) => !v)}
                  className={`studio-btn h-7 text-[11.5px] ${
                    showHighlights
                      ? "border-[var(--st-accent-border)] bg-[var(--st-accent-tint)] text-[var(--st-accent)]"
                      : ""
                  }`}
                  title="Toggle highlighted keywords and edited regions"
                >
                  <Eye size={12} />
                  <span className="hidden sm:inline">Highlights</span>
                </button>
              )}

              <div className="inline-flex items-center rounded-[6px] border border-[var(--st-border)] bg-[var(--st-bg)] h-7 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setZoom((z) => (z === "fit" ? 0.9 : Math.max(0.5, +(z - 0.1).toFixed(2))))}
                  className="h-full px-1.5 text-[var(--st-ink-3)] hover:text-[var(--st-ink)] hover:bg-[var(--st-surface)] cursor-pointer border-0 bg-transparent"
                  aria-label="Zoom out"
                >
                  <ZoomOut size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="h-full px-2 text-[11.5px] tabular-nums font-medium text-[var(--st-ink-2)] hover:bg-[var(--st-surface)] cursor-pointer border-0 bg-transparent"
                  title="Reset to 100%"
                >
                  {zoom === "fit" ? "Fit" : `${Math.round(zoom * 100)}%`}
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => (z === "fit" ? 1.0 : Math.min(1.8, +(z + 0.1).toFixed(2))))}
                  className="h-full px-1.5 text-[var(--st-ink-3)] hover:text-[var(--st-ink)] hover:bg-[var(--st-surface)] cursor-pointer border-0 bg-transparent"
                  aria-label="Zoom in"
                >
                  <ZoomIn size={12} />
                </button>
                <span className="w-px h-3.5 bg-[var(--st-border)]" />
                <button
                  type="button"
                  onClick={() => setZoom((z) => (z === "fit" ? 1 : "fit"))}
                  className="h-full px-1.5 text-[var(--st-ink-3)] hover:text-[var(--st-ink)] hover:bg-[var(--st-surface)] cursor-pointer border-0 bg-transparent"
                  aria-label="Fit entire page"
                  title="Fit whole page"
                >
                  <Maximize2 size={11} />
                </button>
              </div>

              <Pager page={pdfPage} total={pdfCount} onChange={setPdfPage} label="resume" />
            </div>
          </div>

          <div className="studio-doc-canvas">
            <PdfCanvas
              data={showOriginal ? originalPdf : row.pdf}
              highlights={showOriginal ? noHighlights : row.highlights}
              keywords={showOriginal ? noHighlights : row.keywords}
              pageIndex={pdfPage}
              zoom={zoom}
              showHighlights={!showOriginal && showHighlights}
              onCount={setPdfCount}
            />
          </div>
        </section>

        {/* RIGHT: Contextual Inspector */}
        <aside
          aria-label="Resume Inspector"
          className={`studio-inspector-pane ${mobilePane !== "inspector" ? "studio-pane-hidden-mobile" : ""}`}
        >
          {/* Inspector Underline Tab Bar */}
          <div className="studio-inspector-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === "suggestions"}
              onClick={() => setInspectorTab("suggestions")}
              className={`studio-tab-btn ${inspectorTab === "suggestions" ? "is-active" : ""}`}
            >
              <span>Suggestions</span>
              <span className="text-[11px] tabular-nums text-[var(--st-ink-4)] font-normal">
                {pendingCount > 0 ? `${pendingCount} open` : totalSuggestions}
              </span>
              {inspectorTab === "suggestions" && (
                <m.span
                  layoutId="studio-tab-underline"
                  className="studio-tab-underline"
                  transition={{ type: "spring", stiffness: 450, damping: 35 }}
                />
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === "ats"}
              onClick={() => setInspectorTab("ats")}
              className={`studio-tab-btn ${inspectorTab === "ats" ? "is-active" : ""}`}
            >
              <span>ATS Match</span>
              {typeof row.after === "number" && (
                <span className="text-[11px] tabular-nums text-[var(--st-accent)] font-medium">
                  {row.after}
                </span>
              )}
              {inspectorTab === "ats" && (
                <m.span
                  layoutId="studio-tab-underline"
                  className="studio-tab-underline"
                  transition={{ type: "spring", stiffness: 450, damping: 35 }}
                />
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === "jd"}
              onClick={() => setInspectorTab("jd")}
              className={`studio-tab-btn ${inspectorTab === "jd" ? "is-active" : ""}`}
            >
              <span>Job Posting</span>
              {inspectorTab === "jd" && (
                <m.span
                  layoutId="studio-tab-underline"
                  className="studio-tab-underline"
                  transition={{ type: "spring", stiffness: 450, damping: 35 }}
                />
              )}
            </button>
          </div>

          {/* TAB 1: Suggestions */}
          {inspectorTab === "suggestions" && (
            <>
              <div className="px-4 py-2 border-b border-[var(--st-border)] bg-[var(--st-surface)] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <select
                    value={sectionFilter}
                    onChange={(e) => setSectionFilter(e.target.value)}
                    aria-label="Filter by section"
                    className="h-7 rounded-[6px] border border-[var(--st-border)] bg-[var(--st-bg)] px-2 text-[12px] text-[var(--st-ink-2)] capitalize cursor-pointer focus:outline-none focus:border-[var(--st-accent)]"
                  >
                    {sectionsAvailable.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec === "all" ? "All sections" : sec}
                      </option>
                    ))}
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as any)}
                    aria-label="Filter by status"
                    className="h-7 rounded-[6px] border border-[var(--st-border)] bg-[var(--st-bg)] px-2 text-[12px] text-[var(--st-ink-2)] cursor-pointer focus:outline-none focus:border-[var(--st-accent)]"
                  >
                    <option value="all">All ({totalSuggestions})</option>
                    <option value="pending">Pending ({pendingCount})</option>
                    <option value="accepted">Accepted ({acceptedCount})</option>
                    <option value="rejected">
                      Rejected ({choices.filter((c) => c.status === "rejected").length})
                    </option>
                  </select>
                </div>

                {pendingCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      commitChoices(
                        choices.map((c) =>
                          c.status === "pending" ? { ...c, status: "accepted" as const } : c
                        )
                      )
                    }
                    className="text-[12px] font-medium text-[var(--st-accent)] hover:underline cursor-pointer bg-transparent border-0 p-0"
                  >
                    Accept pending ({pendingCount})
                  </button>
                )}
              </div>

              <div className="studio-inspector-scroll">
                {hasUnsavedChanges && (
                  <div className="px-4 py-2 bg-[#0f766e]/[0.06] border-b border-[#0f766e]/20 flex items-center justify-between gap-2 text-[12px]">
                    <span className="text-[var(--st-ink-2)]">
                      Unapplied changes ready to rebuild into PDF.
                    </span>
                    <button
                      type="button"
                      disabled={rebuilding}
                      onClick={() => applyAndRebuild()}
                      className="text-[12px] font-medium text-[var(--st-accent)] hover:underline cursor-pointer bg-transparent border-0 p-0 shrink-0"
                    >
                      {rebuilding ? "Rebuilding…" : "Apply now"}
                    </button>
                  </div>
                )}
                {totalSuggestions === 0 ? (
                  <div className="py-16 px-6 text-center space-y-1.5">
                    <StudioEmptyIllustration variant="check" />
                    <p className="text-[13px] font-medium text-[var(--st-ink)]">
                      No line rewrites proposed
                    </p>
                    <p className="text-[12px] text-[var(--st-ink-3)] max-w-xs mx-auto leading-relaxed">
                      Your existing wording already aligns well with the job requirements, or remaining layout regions were preserved.
                    </p>
                  </div>
                ) : filteredSuggestions.length === 0 ? (
                  <div className="py-14 px-6 text-center space-y-2">
                    <StudioEmptyIllustration variant="check" />
                    <p className="text-[13px] text-[var(--st-ink-3)]">
                      No suggestions match the selected filters.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSectionFilter("all");
                        setStatusFilter("all");
                      }}
                      className="text-[12px] font-medium text-[var(--st-accent)] hover:underline cursor-pointer bg-transparent border-0"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--st-border)]">
                    {filteredSuggestions.map((sugg) => {
                      const choice = choiceById.get(sugg.id);
                      const status = choice?.status || "pending";
                      const activeText = choice?.text ?? sugg.text;
                      const isEditing = editingId === sugg.id;
                      const isRegen = regeneratingId === sugg.id;
                      const diffTokens = computeWordDiff(sugg.original, activeText);

                      return (
                        <div
                          key={sugg.id}
                          className={`px-5 py-4 transition-colors ${
                            status === "rejected" ? "bg-[var(--st-surface)]/70" : "bg-[var(--st-bg)]"
                          }`}
                        >
                          {/* Row Meta */}
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--st-ink-3)]">
                              <span>{sugg.section || "Resume"}</span>
                              {typeof sugg.page === "number" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPdfPage(sugg.page!);
                                    setShowOriginal(false);
                                    setMobilePane("document");
                                  }}
                                  className="normal-case tracking-normal text-[11px] text-[var(--st-ink-4)] hover:text-[var(--st-ink)] cursor-pointer bg-transparent border-0 p-0"
                                >
                                  · p.{sugg.page + 1}
                                </button>
                              )}
                            </div>

                            <span
                              className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium ${
                                status === "accepted"
                                  ? "text-[var(--st-accent)]"
                                  : status === "rejected"
                                  ? "text-[var(--st-ink-4)]"
                                  : "text-amber-700"
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  status === "accepted"
                                    ? "bg-[var(--st-accent)]"
                                    : status === "rejected"
                                    ? "bg-[var(--st-ink-4)]"
                                    : "bg-amber-600"
                                }`}
                              />
                              {status === "accepted"
                                ? "Accepted"
                                : status === "rejected"
                                ? "Rejected"
                                : "Pending"}
                            </span>
                          </div>

                          {/* Diff / Editor Content */}
                          {isEditing ? (
                            <div className="space-y-2 mt-1">
                              <textarea
                                value={draftText}
                                onChange={(e) => setDraftText(e.target.value)}
                                maxLength={300}
                                rows={3}
                                autoFocus
                                className="w-full rounded-[6px] border border-[var(--st-accent)] bg-[var(--st-bg)] p-2.5 text-[13px] leading-relaxed text-[var(--st-ink)] focus:outline-none"
                              />
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] tabular-nums text-[var(--st-ink-4)]">
                                  {draftText.length} / 300 chars
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setEditingId(null)}
                                    className="studio-btn studio-btn-ghost"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const trimmed = draftText.trim();
                                      if (!trimmed) return;
                                      const next = choices.map((c) =>
                                        c.id === sugg.id
                                          ? { ...c, text: trimmed, status: "accepted" as const }
                                          : c
                                      );
                                      commitChoices(next);
                                      setEditingId(null);
                                    }}
                                    className="studio-btn studio-btn-primary"
                                  >
                                    Save edit
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : status === "rejected" ? (
                            <p className="text-[13px] leading-[1.55] text-[var(--st-ink-3)] m-0">
                              {sugg.original}
                            </p>
                          ) : (
                            <div className="space-y-2">
                              <p className="text-[13px] leading-[1.6] text-[var(--st-ink)] m-0">
                                {diffTokens.map((tok, idx) =>
                                  tok.type === "ins" ? (
                                    <ins key={idx} className="studio-diff-ins">
                                      {tok.value}
                                    </ins>
                                  ) : tok.type === "del" ? (
                                    <del key={idx} className="studio-diff-del">
                                      {tok.value}
                                    </del>
                                  ) : (
                                    <span key={idx}>{tok.value}</span>
                                  )
                                )}
                              </p>

                              {sugg.reason && (
                                <p className="text-[12px] leading-snug text-[var(--st-ink-3)] m-0">
                                  {sugg.reason}
                                </p>
                              )}
                            </div>
                          )}

                          {/* State-Driven Contextual Action Bar */}
                          {!isEditing && (
                            <div className="mt-3 flex items-center gap-1.5">
                              {status === "pending" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      commitChoices(
                                        choices.map((c) =>
                                          c.id === sugg.id ? { ...c, status: "accepted" } : c
                                        )
                                      )
                                    }
                                    className="studio-btn studio-btn-primary h-7 px-2.5 text-[11.5px]"
                                  >
                                    <Check size={12} />
                                    Accept
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      commitChoices(
                                        choices.map((c) =>
                                          c.id === sugg.id ? { ...c, status: "rejected" } : c
                                        )
                                      )
                                    }
                                    className="studio-btn h-7 px-2.5 text-[11.5px]"
                                  >
                                    <X size={12} />
                                    Reject
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingId(sugg.id);
                                      setDraftText(activeText);
                                    }}
                                    className="studio-btn studio-btn-ghost h-7 px-2 text-[11.5px]"
                                  >
                                    <Edit3 size={12} />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isRegen}
                                    onClick={() => regenerateSingle(sugg, choice)}
                                    className="studio-btn studio-btn-ghost h-7 px-2 text-[11.5px] ml-auto"
                                    title="Generate an alternative phrasing"
                                  >
                                    <RefreshCw size={12} className={isRegen ? "animate-spin" : ""} />
                                    {isRegen ? "Regenerating…" : "Regenerate"}
                                  </button>
                                </>
                              )}

                              {status === "accepted" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingId(sugg.id);
                                      setDraftText(activeText);
                                    }}
                                    className="studio-btn studio-btn-ghost h-7 px-2 text-[11.5px]"
                                  >
                                    <Edit3 size={12} />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isRegen}
                                    onClick={() => regenerateSingle(sugg, choice)}
                                    className="studio-btn studio-btn-ghost h-7 px-2 text-[11.5px]"
                                    title="Replace with a newly generated option"
                                  >
                                    <RefreshCw size={12} className={isRegen ? "animate-spin" : ""} />
                                    {isRegen ? "Regenerating…" : "Regenerate"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      commitChoices(
                                        choices.map((c) =>
                                          c.id === sugg.id ? { ...c, status: "pending" } : c
                                        )
                                      )
                                    }
                                    className="studio-btn studio-btn-ghost h-7 px-2 text-[11.5px] ml-auto"
                                  >
                                    <RotateCcw size={12} />
                                    Revert
                                  </button>
                                </>
                              )}

                              {status === "rejected" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    commitChoices(
                                      choices.map((c) =>
                                        c.id === sugg.id ? { ...c, status: "pending" } : c
                                      )
                                    )
                                  }
                                  className="studio-btn studio-btn-ghost h-7 px-2 text-[11.5px]"
                                >
                                  <RotateCcw size={12} />
                                  Restore suggestion
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB 2: ATS Match & Evidence */}
          {inspectorTab === "ats" && (
            <div className="studio-inspector-scroll">
              {/* Top Metric Strip */}
              <div className="px-5 py-4 border-b border-[var(--st-border)] space-y-3">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="block text-[11px] uppercase tracking-[0.06em] text-[var(--st-ink-3)] font-medium">
                      ATS Fit Score
                    </span>
                    <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                      <span className="text-2xl font-semibold tracking-tight text-[var(--st-ink)]">
                        {typeof row.after === "number" ? row.after : "—"}
                      </span>
                      <span className="text-[12px] text-[var(--st-ink-4)]">/ 100</span>
                      {typeof row.before === "number" && typeof row.after === "number" && (
                        <span className="text-[11.5px] font-medium text-[var(--st-accent)] ml-1">
                          {row.after >= row.before ? "+" : ""}
                          {row.after - row.before} from {row.before}
                        </span>
                      )}
                    </div>
                  </div>

                  {row.coverage && (
                    <div>
                      <span className="block text-[11px] uppercase tracking-[0.06em] text-[var(--st-ink-3)] font-medium">
                        Supported Coverage
                      </span>
                      <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                        <span className="text-2xl font-semibold tracking-tight text-[var(--st-accent)]">
                          {row.coverage.coverage_percent}%
                        </span>
                        <span className="text-[11.5px] text-[var(--st-ink-3)]">
                          {row.coverage.supported_included_count}/{row.coverage.total_supported_keywords}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {row.coverage && (
                  <>
                    <div className="h-1.5 rounded-full bg-zinc-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--st-accent)] transition-all duration-300"
                        style={{ width: `${Math.min(100, row.coverage.coverage_percent)}%` }}
                      />
                    </div>
                    <p className="text-[11.5px] leading-relaxed text-[var(--st-ink-3)] m-0">
                      ATS Fit weighs role relevance, section structure, and keyword depth across all{" "}
                      {row.coverage.total_relevant_keywords} JD terms. Supported Coverage counts only the{" "}
                      {row.coverage.total_supported_keywords} terms backed by your resume found verbatim in the PDF
                      ({row.coverage.unsupported_count} unsupported excluded).
                    </p>
                  </>
                )}
              </div>

              {!categorizedAts ? (
                <div className="py-12 px-5 text-center text-[12.5px] text-[var(--st-ink-3)]">
                  Keyword coverage details are not available for this legacy review.
                </div>
              ) : (
                <>
                  {/* Category Filter Bar */}
                  <div className="px-4 py-2 border-b border-[var(--st-border)] bg-[var(--st-surface)] flex flex-wrap gap-1">
                    {(
                      [
                        ["all", "All"],
                        ["technical", "Technical"],
                        ["soft", "Soft skills"],
                        ["responsibility", "Responsibilities"],
                        ["qualification", "Qualifications"],
                      ] as [CategoryFilter, string][]
                    ).map(([cat, label]) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`h-6 px-2.5 rounded-[5px] text-[11.5px] font-medium cursor-pointer border transition-colors ${
                          categoryFilter === cat
                            ? "bg-[var(--st-ink)] border-[var(--st-ink)] text-white"
                            : "bg-transparent border-transparent text-[var(--st-ink-3)] hover:text-[var(--st-ink)] hover:bg-zinc-200/60"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="divide-y divide-[var(--st-border)]">
                    {/* Group 1: Matched in Original & Present in PDF */}
                    <section className="px-5 py-3.5">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--st-ink-2)] m-0">
                          Matched Keywords
                        </h3>
                        <span className="text-[11px] tabular-nums text-[var(--st-ink-4)]">
                          {categorizedAts.matchedDirect.length}
                        </span>
                      </div>
                      {categorizedAts.matchedDirect.length === 0 ? (
                        <p className="text-[12px] text-[var(--st-ink-4)] m-0">No keywords in this category.</p>
                      ) : (
                        <ul className="divide-y divide-zinc-100 list-none m-0 p-0">
                          {categorizedAts.matchedDirect.map((item) => (
                            <li key={item.term}>
                              <button
                                type="button"
                                onClick={() => jumpToKeyword(item.term, item.locations[0]?.page)}
                                className="w-full text-left py-2 flex items-start justify-between gap-3 hover:bg-[var(--st-surface)] -mx-2 px-2 rounded-[5px] cursor-pointer border-0 bg-transparent transition-colors"
                              >
                                <div className="min-w-0">
                                  <span className="text-[12.5px] font-medium text-[var(--st-ink)] block">
                                    {item.term}
                                  </span>
                                  {item.locations[0]?.snippet && (
                                    <span className="text-[11.5px] text-[var(--st-ink-3)] line-clamp-1 block mt-0.5">
                                      {item.locations[0].snippet}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-[var(--st-accent)] capitalize shrink-0 tabular-nums pt-0.5">
                                  {item.locations[0]?.section} · p.{item.locations[0]?.page}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    {/* Group 2: Added via Tailoring (Supported & Newly Surfaced) */}
                    {categorizedAts.surfacedTailoring.length > 0 && (
                      <section className="px-5 py-3.5">
                        <div className="flex items-center justify-between mb-2">
                          <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--st-accent)] m-0">
                            Surfaced via Tailoring
                          </h3>
                          <span className="text-[11px] tabular-nums text-[var(--st-ink-4)]">
                            {categorizedAts.surfacedTailoring.length}
                          </span>
                        </div>
                        <ul className="divide-y divide-zinc-100 list-none m-0 p-0">
                          {categorizedAts.surfacedTailoring.map((item) => (
                            <li key={item.term}>
                              <button
                                type="button"
                                onClick={() => jumpToKeyword(item.term, item.locations[0]?.page)}
                                className="w-full text-left py-2 flex items-start justify-between gap-3 hover:bg-[var(--st-surface)] -mx-2 px-2 rounded-[5px] cursor-pointer border-0 bg-transparent transition-colors"
                              >
                                <div className="min-w-0">
                                  <span className="text-[12.5px] font-medium text-[var(--st-ink)] block">
                                    {item.term}
                                  </span>
                                  {item.evidence && (
                                    <span className="text-[11.5px] text-[var(--st-ink-3)] block mt-0.5">
                                      Evidence: {item.evidence}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-[var(--st-accent)] capitalize shrink-0 tabular-nums pt-0.5">
                                  {item.locations[0]?.section} · p.{item.locations[0]?.page}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}

                    {/* Group 3: Supported by Resume Evidence, Not Yet Explicit in PDF */}
                    <section className="px-5 py-3.5">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-amber-800 m-0">
                          Supported — Not Explicitly Mentioned
                        </h3>
                        <span className="text-[11px] tabular-nums text-[var(--st-ink-4)]">
                          {categorizedAts.supportedMissing.length}
                        </span>
                      </div>
                      {categorizedAts.supportedMissing.length === 0 ? (
                        <p className="text-[12px] text-[var(--st-ink-4)] m-0">
                          All supported keywords appear explicitly in the PDF.
                        </p>
                      ) : (
                        <ul className="divide-y divide-zinc-100 list-none m-0 p-0">
                          {categorizedAts.supportedMissing.map((item) => (
                            <li key={item.term} className="py-2 flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <span className="text-[12.5px] font-medium text-[var(--st-ink)] block">
                                  {item.term}
                                </span>
                                <span className="text-[11.5px] text-[var(--st-ink-3)] block mt-0.5">
                                  {item.reason}
                                </span>
                              </div>
                              <span className="text-[11px] text-amber-700 capitalize shrink-0 pt-0.5">
                                {item.target_section}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    {/* Group 4: Unsupported JD Requirements */}
                    <section className="px-5 py-3.5">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--st-ink-3)] m-0">
                          Unsupported JD Requirements
                        </h3>
                        <span className="text-[11px] tabular-nums text-[var(--st-ink-4)]">
                          {categorizedAts.unsupported.length}
                        </span>
                      </div>
                      {categorizedAts.unsupported.length === 0 ? (
                        <p className="text-[12px] text-[var(--st-ink-4)] m-0">None in this category.</p>
                      ) : (
                        <ul className="divide-y divide-zinc-100 list-none m-0 p-0">
                          {categorizedAts.unsupported.map((item) => (
                            <li key={item.term} className="py-2">
                              <span className="text-[12.5px] font-medium text-[var(--st-ink-2)] block">
                                {item.term}
                              </span>
                              <span className="text-[11.5px] text-[var(--st-ink-3)] block mt-0.5">
                                {item.reason}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 3: Job Posting */}
          {inspectorTab === "jd" && (
            <div className="studio-inspector-scroll px-5 py-4">
              <p className="text-[11.5px] text-[var(--st-ink-3)] mb-3 m-0">
                Highlighted terms match your tailored PDF. Click any highlighted term to locate it in the document.
              </p>
              <div className="text-[12.5px] leading-[1.7] text-[var(--st-ink-2)] whitespace-pre-wrap break-words">
                {jdHighlightedParts.map((part, i) =>
                  i % 2 === 0 ? (
                    part
                  ) : (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        const hit = row.keywords.find((k) => k.term === part.toLowerCase());
                        jumpToKeyword(part, hit ? hit.page + 1 : undefined);
                      }}
                      className="rounded-[3px] bg-[var(--st-accent-tint)] px-1 text-[var(--st-accent)] font-medium hover:bg-[#99f6e4]/60 cursor-pointer border-0"
                      title="Jump to keyword in PDF"
                    >
                      {part}
                    </button>
                  )
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
