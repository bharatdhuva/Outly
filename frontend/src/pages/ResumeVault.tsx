import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { m, AnimatePresence } from "motion/react";
import { dur, ease } from "@/lib/motion-tokens";
import { api, type ResumeVaultItem } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Link, useNavigate } from "react-router-dom";
import StudioPdfCanvas from "@/components/StudioPdfCanvas";
import StudioEmptyIllustration from "@/components/StudioEmptyIllustration";
import PdfViewer from "@/components/PdfViewer";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Upload,
  Trash2,
  Copy,
  Edit2,
  Check,
  Loader2,
  Calendar,
  ChevronRight,
  ChevronLeft,
  X,
  FileText,
  Sparkles,
  ZoomIn,
  ZoomOut,
  Maximize2,
} from "lucide-react";
import "./ResumeVault.css";

interface ResumeDocSection {
  title: string;
  content: string;
}

interface ParsedResumeDoc {
  name: string;
  subtitle: string;
  sections: ResumeDocSection[];
}

function formatResumeDate(dateStr?: string | Date): string {
  if (!dateStr) return "—";
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function parseResumeDocument(
  content: string | null | undefined,
  fallbackName: string,
  fallbackEmail: string
): ParsedResumeDoc {
  const defaultDoc: ParsedResumeDoc = {
    name: fallbackName || "Candidate",
    subtitle: fallbackEmail || "Resume Document",
    sections: [],
  };

  if (!content || !content.trim()) return defaultDoc;

  const lines = content
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return defaultDoc;

  const sectionKeywords = [
    "EDUCATION",
    "SKILLS",
    "PROJECTS",
    "EXPERIENCE",
    "WORK EXPERIENCE",
    "PROFESSIONAL EXPERIENCE",
    "SUMMARY",
    "ABOUT",
    "CERTIFICATIONS",
    "ACHIEVEMENTS",
  ];

  let name = fallbackName || "Candidate";
  let subtitle = fallbackEmail || "";
  const sections: ResumeDocSection[] = [];

  let firstSectionIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const upper = lines[i].toUpperCase().replace(/[^A-Z ]/g, "").trim();
    if (sectionKeywords.some((kw) => upper === kw || upper.startsWith(kw + " "))) {
      firstSectionIdx = i;
      break;
    }
  }

  if (firstSectionIdx > 0) {
    name = lines[0] || name;
    if (firstSectionIdx > 1) {
      subtitle = lines.slice(1, firstSectionIdx).join(" · ");
    }
  } else if (firstSectionIdx === -1) {
    return {
      name: lines[0] || name,
      subtitle: lines.length > 1 ? lines[1] : subtitle,
      sections: lines.length > 2 ? [{ title: "CONTENT", content: lines.slice(2).join("\n") }] : [],
    };
  }

  let currentTitle = "";
  let currentLines: string[] = [];

  for (let i = firstSectionIdx; i < lines.length; i++) {
    const line = lines[i];
    const upper = line.toUpperCase().replace(/[^A-Z ]/g, "").trim();
    const isHeader = sectionKeywords.some((kw) => upper === kw || upper.startsWith(kw + " "));

    if (isHeader) {
      if (currentTitle && currentLines.length > 0) {
        sections.push({ title: currentTitle, content: currentLines.join("\n") });
      }
      currentTitle = upper;
      currentLines = [];
    } else {
      currentLines.push(line);
    }
  }

  if (currentTitle && currentLines.length > 0) {
    sections.push({ title: currentTitle, content: currentLines.join("\n") });
  }

  return { name, subtitle, sections };
}

export default function ResumeVaultPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedResumeId, setSelectedResumeId] = useState<string | number | null>(null);
  const [activePreviewTab, setActivePreviewTab] = useState<"preview" | "applications">("preview");
  const [isDragging, setIsDragging] = useState(false);

  // PDF viewport controls (matching Studio)
  const [pdfPage, setPdfPage] = useState(0);
  const [pdfCount, setPdfCount] = useState(1);
  const [zoom, setZoom] = useState<number | "fit">(1);

  // Upload state
  const [fileToUpload, setFileToUpload] = useState<File | null>(null);
  const [resumeLabel, setResumeLabel] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Delete inline popover state
  const [deleteTargetId, setDeleteTargetId] = useState<string | number | null>(null);

  // Inline edit state for resume version title
  const [isEditingInline, setIsEditingInline] = useState(false);
  const [inlineLabel, setInlineLabel] = useState("");
  const inlineInputRef = useRef<HTMLInputElement>(null);

  const { data: serverResumes = [], isLoading: resumesLoading } = useQuery({
    queryKey: ["resume", "list"],
    queryFn: api.resume.list,
  });

  const { data: applications = [] } = useQuery({
    queryKey: ["applications"],
    queryFn: api.applications.list,
  });

  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: api.settings.get,
  });

  const { data: userData } = useQuery({
    queryKey: ["currentUser"],
    queryFn: api.auth.me,
  });

  const userName = userData?.user?.fullName || settings?.full_name || "Candidate";
  const userEmail = userData?.user?.email || "";
  const resumes: ResumeVaultItem[] = serverResumes;

  useEffect(() => {
    if (resumes.length > 0) {
      const currentExists = resumes.some((r) => String(r.id) === String(selectedResumeId));
      if (!currentExists) {
        const defaultRes = resumes.find((r) => r.is_default === 1);
        setSelectedResumeId(defaultRes ? defaultRes.id : resumes[0].id);
      }
    } else {
      setSelectedResumeId(null);
    }
  }, [resumes, selectedResumeId]);

  useEffect(() => {
    setIsEditingInline(false);
    setPdfPage(0);
    setPdfCount(1);
    setZoom(1);
  }, [selectedResumeId]);

  useEffect(() => {
    if (isEditingInline) {
      setTimeout(() => {
        inlineInputRef.current?.focus();
        inlineInputRef.current?.select();
      }, 40);
    }
  }, [isEditingInline]);

  const setDefaultMutation = useMutation({
    mutationFn: (id: string | number) => api.resume.setDefault(String(id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["resume", "list"] });
      toast({
        title: "Default updated",
        description: "This resume is now your default version.",
      });
    },
    onError: (err) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: String(err),
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string | number) => api.resume.delete(String(id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["resume", "list"] });
      queryClient.invalidateQueries({ queryKey: ["applications"] });
      setSelectedResumeId(null);
      toast({
        title: "Resume removed",
        description: "The version was deleted from your vault.",
      });
    },
    onError: (err) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: String(err),
      });
    },
  });

  const updateLabelMutation = useMutation({
    mutationFn: ({ id, label }: { id: string | number; label: string }) =>
      api.resume.update(String(id), { label }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["resume", "list"] });
      toast({
        title: "Renamed",
        description: "Resume version title updated.",
      });
    },
    onError: (err) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: String(err),
      });
    },
  });

  const validateAndQueueFile = (file: File) => {
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "txt" && ext !== "pdf" && ext !== "docx") {
      toast({
        variant: "destructive",
        title: "Unsupported format",
        description: "Upload a PDF, DOCX, or TXT file.",
      });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast({
        variant: "destructive",
        title: "File too large",
        description: "Maximum file size allowed is 5 MB.",
      });
      return;
    }

    setFileToUpload(file);
    const baseName = file.name.replace(/\.[^/.]+$/, "");
    setResumeLabel(baseName.split("_").join(" ").split("-").join(" "));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) validateAndQueueFile(file);
  };

  const handleSaveResume = async () => {
    if (!fileToUpload) return;
    if (!resumeLabel.trim()) {
      toast({
        variant: "destructive",
        title: "Label required",
        description: "Enter a name for this resume version.",
      });
      return;
    }

    setIsSaving(true);
    try {
      const result = await api.resume.upload(fileToUpload, resumeLabel.trim());
      queryClient.invalidateQueries({ queryKey: ["resume", "list"] });
      setFileToUpload(null);
      setResumeLabel("");
      setSelectedResumeId(result.id);
      setActivePreviewTab("preview");
      toast({
        title: "Saved to Vault",
        description: `Added "${resumeLabel.trim()}".`,
      });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Upload failed",
        description: String(err),
      });
    } finally {
      setIsSaving(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const selectedResume =
    resumes.find((r) => String(r.id) === String(selectedResumeId)) || (resumes.length > 0 ? resumes[0] : null);

  const linkedApps = selectedResume
    ? applications.filter((app) => String(app.resume_version_used) === String(selectedResume.id))
    : [];

  const handleCopyText = (text: string | null) => {
    if (!text) {
      toast({
        title: "No plain text stored",
        description: "This file is stored as a binary document.",
      });
      return;
    }
    navigator.clipboard.writeText(text);
    toast({
      title: "Copied",
      description: "Resume text copied to clipboard.",
    });
  };

  const handleSaveInlineLabel = () => {
    if (!selectedResume) return;
    const trimmed = inlineLabel.trim();
    if (!trimmed || trimmed === selectedResume.label) {
      setIsEditingInline(false);
      return;
    }
    updateLabelMutation.mutate(
      { id: selectedResume.id, label: trimmed },
      { onSettled: () => setIsEditingInline(false) }
    );
  };

  const parsedDoc = parseResumeDocument(selectedResume?.content, userName, userEmail);
  const isPdf = selectedResume?.filename?.toLowerCase().endsWith(".pdf") ?? false;
  const pdfUrl = selectedResume ? api.resume.getFileUrl(String(selectedResume.id)) : null;

  return (
    <div className="outly-vault">
      <div className="vault-shell">
        {/* Unified Top Header Aligned With Navbar */}
        <header className="vault-topbar">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--vt-ink)] m-0">
              Resume Vault
            </h1>
            <span className="text-[12px] text-[var(--vt-ink-3)] tabular-nums">
              {resumes.length} {resumes.length === 1 ? "version" : "versions"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="vault-btn vault-btn-primary"
          >
            <Upload size={13} />
            <span>Upload resume</span>
          </button>
        </header>

        {/* Loading Skeleton */}
        {resumesLoading ? (
          <div className="vault-split" role="status" aria-label="Loading resume vault">
            <aside className="vault-sidebar p-4 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="space-y-1.5 pb-3 border-b border-zinc-100">
                  <div className="h-3.5 w-36 rounded bg-zinc-100 animate-pulse" />
                  <div className="h-3 w-24 rounded bg-zinc-100 animate-pulse" />
                </div>
              ))}
            </aside>
            <main className="vault-doc-desk">
              <div className="vault-paper-sheet w-[480px] h-[620px] animate-pulse" />
            </main>
          </div>
        ) : resumes.length === 0 ? (
          /* Single Focused Empty State */
          <div className="flex-1 flex items-center justify-center p-6 sm:p-12 bg-[var(--vt-surface)]">
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) validateAndQueueFile(file);
              }}
              className={`w-full max-w-md rounded-[8px] border border-dashed p-10 text-center transition-colors cursor-pointer bg-[var(--vt-bg)] ${
                isDragging
                  ? "border-[var(--vt-accent)] bg-[var(--vt-accent-tint)]"
                  : "border-[var(--vt-border-strong)] hover:border-[var(--vt-accent)]"
              }`}
            >
              <StudioEmptyIllustration variant="vault" />
              <h2 className="text-[14px] font-semibold text-[var(--vt-ink)] m-0">
                Add your first resume
              </h2>
              <p className="text-[12.5px] text-[var(--vt-ink-3)] mt-1.5 mb-5 leading-relaxed">
                Store base and role-specific resumes here to reuse them in ATS checks and Resume Studio. Supports PDF, DOCX, or TXT up to 5 MB.
              </p>
              <span className="vault-btn vault-btn-primary inline-flex">
                <Upload size={13} />
                Choose file or drop here
              </span>
            </div>
          </div>
        ) : (
          /* Container-Aligned Two-Panel Workspace */
          <div className="vault-split">
            {/* LEFT: Version History List */}
            <aside className="vault-sidebar" aria-label="Resume versions">
              <div className="px-3.5 py-2 border-b border-[var(--vt-border)] bg-[var(--vt-surface)] flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--vt-ink-3)]">
                  Saved Versions
                </span>
                <span className="text-[11px] text-[var(--vt-ink-4)]">PDF · DOCX · TXT</span>
              </div>

              <div className="flex-1 overflow-y-auto">
                {resumes.map((resumeItem) => {
                  const isSelected = String(selectedResumeId) === String(resumeItem.id);
                  const isDefault = resumeItem.is_default === 1;
                  const appCount = applications.filter(
                    (app) => String(app.resume_version_used) === String(resumeItem.id)
                  ).length;

                  return (
                    <div
                      key={resumeItem.id}
                      onClick={() => setSelectedResumeId(resumeItem.id)}
                      data-selected={isSelected}
                      className="vault-version-row group"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="text-[12.5px] font-medium text-[var(--vt-ink)] truncate m-0">
                              {resumeItem.label}
                            </h3>
                            {isDefault && (
                              <span className="text-[10.5px] font-medium text-[var(--vt-accent)] shrink-0">
                                Default
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[var(--vt-ink-3)] truncate m-0 mt-0.5">
                            {resumeItem.filename}
                          </p>
                        </div>

                        <div
                          className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
                            deleteTargetId === resumeItem.id
                              ? "opacity-100"
                              : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                          }`}
                        >
                          {!isDefault && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDefaultMutation.mutate(resumeItem.id);
                              }}
                              className="p-1 rounded-[4px] text-[var(--vt-ink-4)] hover:text-[var(--vt-accent)] hover:bg-zinc-200/60 cursor-pointer border-0 bg-transparent"
                              title="Set as default resume"
                            >
                              <Check size={13} />
                            </button>
                          )}

                          <Popover
                            open={deleteTargetId === resumeItem.id}
                            onOpenChange={(open) => {
                              if (!open) setDeleteTargetId(null);
                            }}
                          >
                            <PopoverTrigger asChild>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeleteTargetId(resumeItem.id);
                                }}
                                className={`p-1 rounded-[4px] cursor-pointer border-0 bg-transparent ${
                                  deleteTargetId === resumeItem.id
                                    ? "text-red-600 bg-red-50"
                                    : "text-[var(--vt-ink-4)] hover:text-red-600 hover:bg-red-50"
                                }`}
                                title="Delete version"
                              >
                                <Trash2 size={13} />
                              </button>
                            </PopoverTrigger>
                            <PopoverContent
                              align="end"
                              side="bottom"
                              sideOffset={6}
                              onClick={(e) => e.stopPropagation()}
                              className="w-56 p-3.5 bg-white border border-zinc-200 rounded-[8px] z-50 text-left shadow-sm"
                            >
                              <p className="text-[12.5px] font-semibold text-zinc-900 m-0">
                                Delete resume version?
                              </p>
                              <p className="text-[11.5px] text-zinc-500 mt-1 leading-snug m-0">
                                Remove <span className="font-medium text-zinc-800">"{resumeItem.label}"</span> from your vault.
                              </p>
                              <div className="flex items-center justify-end gap-1.5 mt-3 pt-2 border-t border-zinc-100">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDeleteTargetId(null);
                                  }}
                                  className="vault-btn h-7 px-2.5 text-[11.5px]"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    deleteMutation.mutate(resumeItem.id);
                                    setDeleteTargetId(null);
                                  }}
                                  disabled={deleteMutation.isPending}
                                  className="vault-btn h-7 px-2.5 text-[11.5px] bg-red-600 border-red-600 text-white hover:bg-red-700 hover:border-red-700 hover:text-white"
                                >
                                  {deleteMutation.isPending ? "Deleting…" : "Delete"}
                                </button>
                              </div>
                            </PopoverContent>
                          </Popover>
                        </div>
                      </div>

                      <div className="mt-1 text-[11px] text-[var(--vt-ink-4)] tabular-nums">
                        {formatResumeDate(resumeItem.created_at || (resumeItem as any).createdAt)} · {appCount}{" "}
                        {appCount === 1 ? "application" : "applications"}
                      </div>
                    </div>
                  );
                })}
              </div>
            </aside>

            {/* RIGHT: Document Preview & Linked Applications */}
            <main className="vault-main">
              {selectedResume && (
                <>
                  {/* Selected Version Header Bar */}
                  <div className="px-4 py-2.5 border-b border-[var(--vt-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 shrink-0">
                    <div className="min-w-0">
                      {isEditingInline ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            ref={inlineInputRef}
                            type="text"
                            value={inlineLabel}
                            onChange={(e) => setInlineLabel(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleSaveInlineLabel();
                              } else if (e.key === "Escape") {
                                setIsEditingInline(false);
                              }
                            }}
                            className="h-7 text-[14px] font-semibold text-[var(--vt-ink)] bg-white border border-[var(--vt-accent)] rounded-[6px] px-2 outline-none max-w-xs"
                            placeholder="Resume title"
                          />
                          <button
                            type="button"
                            onClick={handleSaveInlineLabel}
                            disabled={updateLabelMutation.isPending || !inlineLabel.trim()}
                            className="vault-btn h-7 w-7 p-0 text-[var(--vt-accent)]"
                            title="Save"
                          >
                            {updateLabelMutation.isPending ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <Check size={13} />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsEditingInline(false)}
                            className="vault-btn h-7 w-7 p-0"
                            title="Cancel"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setInlineLabel(selectedResume.label);
                            setIsEditingInline(true);
                          }}
                          className="group/title inline-flex items-center gap-1.5 text-left bg-transparent border-0 p-0 cursor-pointer"
                          title="Click to rename"
                        >
                          <h2 className="text-[14px] font-semibold text-[var(--vt-ink)] tracking-[-0.015em] m-0 truncate">
                            {selectedResume.label}
                          </h2>
                          <Edit2
                            size={12}
                            className="text-[var(--vt-ink-4)] opacity-0 group-hover/title:opacity-100 transition-opacity shrink-0"
                          />
                        </button>
                      )}
                      <p className="text-[11px] text-[var(--vt-ink-3)] m-0 truncate">
                        {selectedResume.filename}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          sessionStorage.setItem("rt_selectedVaultId", String(selectedResume.id));
                          navigate("/resume-tailor");
                        }}
                        className="vault-btn"
                      >
                        <Sparkles size={12} className="text-[var(--vt-accent)]" />
                        <span>Tailor in Studio</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate("/ats-score")}
                        className="vault-btn"
                      >
                        Check ATS
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyText(selectedResume.content)}
                        className="vault-btn"
                      >
                        <Copy size={12} />
                        <span>Copy text</span>
                      </button>
                    </div>
                  </div>

                  {/* Underline Tab Bar + Document Zoom/Page Controls */}
                  <div className="vault-tabs-bar">
                    <div className="vault-tabs-group" role="tablist">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={activePreviewTab === "preview"}
                        onClick={() => setActivePreviewTab("preview")}
                        className={`vault-tab-btn ${activePreviewTab === "preview" ? "is-active" : ""}`}
                      >
                        Document Preview
                        {activePreviewTab === "preview" && (
                          <m.span
                            layoutId="vault-tab-underline"
                            className="vault-tab-underline"
                            transition={{ type: "spring", stiffness: 450, damping: 35 }}
                          />
                        )}
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={activePreviewTab === "applications"}
                        onClick={() => setActivePreviewTab("applications")}
                        className={`vault-tab-btn ${activePreviewTab === "applications" ? "is-active" : ""}`}
                      >
                        <span>Linked Applications</span>
                        <span className="text-[11px] tabular-nums text-[var(--vt-ink-4)] font-normal">
                          {linkedApps.length}
                        </span>
                        {activePreviewTab === "applications" && (
                          <m.span
                            layoutId="vault-tab-underline"
                            className="vault-tab-underline"
                            transition={{ type: "spring", stiffness: 450, damping: 35 }}
                          />
                        )}
                      </button>
                    </div>

                    {activePreviewTab === "preview" && isPdf && (
                      <div className="flex items-center gap-1.5 py-1">
                        <div className="inline-flex items-center rounded-[6px] border border-[var(--vt-border)] bg-[var(--vt-bg)] h-6 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => setZoom((z) => (z === "fit" ? 0.9 : Math.max(0.5, +(z - 0.1).toFixed(2))))}
                            className="h-full px-1.5 text-[var(--vt-ink-3)] hover:text-[var(--vt-ink)] hover:bg-[var(--vt-surface)] cursor-pointer border-0 bg-transparent"
                            aria-label="Zoom out"
                          >
                            <ZoomOut size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setZoom(1)}
                            className="h-full px-2 text-[11px] tabular-nums font-medium text-[var(--vt-ink-2)] hover:bg-[var(--vt-surface)] cursor-pointer border-0 bg-transparent"
                            title="Reset to 100%"
                          >
                            {zoom === "fit" ? "Fit" : `${Math.round(zoom * 100)}%`}
                          </button>
                          <button
                            type="button"
                            onClick={() => setZoom((z) => (z === "fit" ? 1.0 : Math.min(1.8, +(z + 0.1).toFixed(2))))}
                            className="h-full px-1.5 text-[var(--vt-ink-3)] hover:text-[var(--vt-ink)] hover:bg-[var(--vt-surface)] cursor-pointer border-0 bg-transparent"
                            aria-label="Zoom in"
                          >
                            <ZoomIn size={11} />
                          </button>
                          <span className="w-px h-3 bg-[var(--vt-border)]" />
                          <button
                            type="button"
                            onClick={() => setZoom((z) => (z === "fit" ? 1 : "fit"))}
                            className="h-full px-1.5 text-[var(--vt-ink-3)] hover:text-[var(--vt-ink)] hover:bg-[var(--vt-surface)] cursor-pointer border-0 bg-transparent"
                            aria-label="Fit entire page"
                            title="Fit whole page"
                          >
                            <Maximize2 size={10} />
                          </button>
                        </div>

                        {pdfCount > 1 && (
                          <div className="inline-flex items-center gap-0.5 text-[11px] tabular-nums text-[var(--vt-ink-3)]">
                            <button
                              type="button"
                              disabled={!pdfPage}
                              onClick={() => setPdfPage((p) => p - 1)}
                              className="p-1 rounded hover:bg-[var(--vt-surface)] disabled:opacity-35 cursor-pointer border-0 bg-transparent"
                              aria-label="Previous page"
                            >
                              <ChevronLeft size={12} />
                            </button>
                            <span className="font-medium text-[var(--vt-ink-2)]">
                              {pdfPage + 1}/{pdfCount}
                            </span>
                            <button
                              type="button"
                              disabled={pdfPage >= pdfCount - 1}
                              onClick={() => setPdfPage((p) => p + 1)}
                              className="p-1 rounded hover:bg-[var(--vt-surface)] disabled:opacity-35 cursor-pointer border-0 bg-transparent"
                              aria-label="Next page"
                            >
                              <ChevronRight size={12} />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Tab Body */}
                  <AnimatePresence mode="wait">
                    {activePreviewTab === "preview" ? (
                      <m.div
                        key={`vault-preview-${selectedResume.id}`}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: dur.micro / 1000, ease: ease.out }}
                        className="vault-doc-desk"
                      >
                        {isPdf && pdfUrl ? (
                          <StudioPdfCanvas
                            url={pdfUrl}
                            pageIndex={pdfPage}
                            zoom={zoom}
                            sheetClassName="vault-paper-sheet"
                            onCount={setPdfCount}
                          />
                        ) : selectedResume.content ? (
                          <div className="vault-paper-sheet w-full max-w-[680px] p-8 sm:p-10 text-left">
                            <div className="border-b border-zinc-200 pb-4 mb-5">
                              <h3 className="text-[17px] font-semibold text-zinc-950 m-0">
                                {parsedDoc.name}
                              </h3>
                              {parsedDoc.subtitle && (
                                <p className="text-[12px] text-zinc-500 mt-1 m-0">{parsedDoc.subtitle}</p>
                              )}
                            </div>
                            <div className="space-y-4">
                              {parsedDoc.sections.map((sec, idx) => (
                                <div key={idx} className="space-y-1">
                                  <h4 className="text-[10.5px] font-semibold text-zinc-500 tracking-[0.12em] uppercase border-b border-zinc-100 pb-1 m-0">
                                    {sec.title}
                                  </h4>
                                  <div className="text-[12px] text-zinc-800 leading-relaxed whitespace-pre-line">
                                    {sec.content}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <PdfViewer
                            url={pdfUrl}
                            filename={selectedResume.filename}
                            maxHeight="max-h-[720px]"
                            className="bg-white border-0 p-0"
                          />
                        )}
                      </m.div>
                    ) : (
                      <m.div
                        key="vault-applications"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: dur.micro / 1000, ease: ease.out }}
                        className="flex-1 overflow-y-auto p-5 bg-[var(--vt-bg)]"
                      >
                        {linkedApps.length === 0 ? (
                          <div className="py-14 text-center max-w-sm mx-auto space-y-2">
                            <StudioEmptyIllustration variant="links" />
                            <p className="text-[13px] font-medium text-[var(--vt-ink)] m-0">
                              No linked applications yet
                            </p>
                            <p className="text-[12px] text-[var(--vt-ink-3)] leading-relaxed m-0">
                              Track roles in Applications Tracker to link which resume version was submitted.
                            </p>
                            <div className="pt-2">
                              <Link to="/applications" className="vault-btn inline-flex">
                                Open Applications Tracker
                                <ChevronRight size={13} />
                              </Link>
                            </div>
                          </div>
                        ) : (
                          <div className="border border-[var(--vt-border)] rounded-[8px] divide-y divide-[var(--vt-border)]">
                            {linkedApps.map((app) => (
                              <div
                                key={app.id}
                                className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-[var(--vt-surface)] transition-colors"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[13px] font-medium text-[var(--vt-ink)] truncate">
                                      {app.company}
                                    </span>
                                    <span className="text-[11px] font-medium capitalize px-2 py-0.5 rounded-[4px] bg-zinc-100 text-zinc-700">
                                      {app.stage}
                                    </span>
                                  </div>
                                  <p className="text-[12px] text-[var(--vt-ink-3)] truncate m-0 mt-0.5">
                                    {app.role}
                                  </p>
                                </div>
                                <div className="flex items-center gap-4 shrink-0 text-[11.5px] text-[var(--vt-ink-3)]">
                                  <span className="hidden sm:inline-flex items-center gap-1 tabular-nums">
                                    <Calendar size={12} />
                                    {new Date(app.createdAt || (app as any).created_at).toLocaleDateString()}
                                  </span>
                                  <Link
                                    to="/applications"
                                    className="text-[12px] font-medium text-[var(--vt-accent)] hover:underline inline-flex items-center gap-0.5"
                                  >
                                    Tracker <ChevronRight size={12} />
                                  </Link>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </m.div>
                    )}
                  </AnimatePresence>
                </>
              )}
            </main>
          </div>
        )}
      </div>

      {/* Upload Label Modal */}
      <Dialog open={fileToUpload !== null} onOpenChange={(open) => !open && setFileToUpload(null)}>
        <DialogContent className="w-[94%] sm:max-w-[400px] border-zinc-200 bg-white p-5 font-sans rounded-[8px]">
          <DialogHeader className="text-left space-y-1">
            <DialogTitle className="text-[15px] font-semibold text-zinc-950">
              Save Resume Version
            </DialogTitle>
            <DialogDescription className="text-[12px] text-zinc-500">
              File: <span className="font-mono text-zinc-800">{fileToUpload?.name}</span>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5 py-3">
            <label className="text-[12px] font-medium text-zinc-700 block">Version label</label>
            <input
              type="text"
              required
              placeholder="e.g. Backend Engineer — Base"
              className="w-full h-9 rounded-[6px] border border-zinc-200 bg-white px-2.5 text-[12.5px] outline-none focus:border-[#0f766e] text-zinc-900 placeholder:text-zinc-400"
              value={resumeLabel}
              onChange={(e) => setResumeLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleSaveResume();
                }
              }}
            />
          </div>

          <DialogFooter className="flex flex-col sm:flex-row gap-2 justify-end border-t border-zinc-100 pt-3">
            <Button
              type="button"
              variant="outline"
              className="border-zinc-200 text-[12px] font-medium h-8 rounded-[6px]"
              onClick={() => setFileToUpload(null)}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveResume}
              disabled={isSaving}
              className="bg-[#0f766e] hover:bg-[#0d625c] text-white text-[12px] font-medium h-8 rounded-[6px]"
            >
              {isSaving ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Saving…
                </>
              ) : (
                "Save to Vault"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.txt"
        onChange={handleFileUpload}
        className="hidden"
      />
    </div>
  );
}
