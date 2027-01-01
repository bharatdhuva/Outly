import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type TrackerApplication, type ResumeVaultItem } from "@/lib/api";
import { Textarea } from "@/components/ui/textarea";
import { notify } from "@/lib/notify";
import AppsEmptyIllustration from "@/components/AppsEmptyIllustration";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Plus,
  Trash2,
  ExternalLink,
  Search,
  FileText,
  ChevronLeft,
  ChevronRight,
  X,
  LayoutGrid,
  List,
  Loader2,
} from "lucide-react";
import { m, AnimatePresence } from "motion/react";
import { dur, ease, spring } from "@/lib/motion-tokens";
import "./Applications.css";

const STAGES = [
  { id: "saved", label: "Saved", color: "#71717a", bg: "#f4f4f5" },
  { id: "applied", label: "Applied", color: "#0284c7", bg: "#f0f9ff" },
  { id: "interview", label: "Interview", color: "#b45309", bg: "#fffbeb" },
  { id: "offer", label: "Offer", color: "#0f766e", bg: "#f0fdfa" },
  { id: "rejected", label: "Rejected", color: "#dc2626", bg: "#fef2f2" },
] as const;

type StageId = (typeof STAGES)[number]["id"];

function CompanyLogo({ company, size = 24 }: { company: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const initial = (company || "?").trim().charAt(0).toUpperCase();

  const domain = (company || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .split(/\s+/)[0];
  const logoUrl = `https://logo.clearbit.com/${domain}.com`;

  useEffect(() => {
    setFailed(false);
  }, [company]);

  if (failed || !domain) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-[5px] bg-zinc-100 border border-zinc-200 text-zinc-700 font-semibold text-[11px] flex items-center justify-center shrink-0 select-none"
      >
        {initial}
      </div>
    );
  }

  return (
    <img
      src={logoUrl}
      alt={company}
      style={{ width: size, height: size }}
      className="rounded-[5px] object-contain shrink-0 bg-white border border-zinc-200"
      onError={() => setFailed(true)}
    />
  );
}

const getRelativeTime = (dateString?: string) => {
  if (!dateString) return "Active";
  try {
    const diff = Date.now() - new Date(dateString).getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    if (days <= 0) return "Today";
    if (days < 7) return `${days}d ago`;
    const weeks = Math.floor(days / 7);
    if (weeks <= 4) return `${weeks}w ago`;
    return `${Math.floor(days / 30)}mo ago`;
  } catch {
    return "Active";
  }
};

const formatCardDate = (dateString?: string) => {
  if (!dateString) return "";
  try {
    return new Date(dateString).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  } catch {
    return "";
  }
};

export default function Applications() {
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState<"board" | "list">("board");
  const [selectedApp, setSelectedApp] = useState<TrackerApplication | null>(null);
  const [localNotes, setLocalNotes] = useState("");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [dragOverStage, setDragOverStage] = useState<StageId | null>(null);

  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  const [mobileStageIdx, setMobileStageIdx] = useState(0);

  // Add Form State
  const [newCompany, setNewCompany] = useState("");
  const [newRole, setNewRole] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [newStage, setNewStage] = useState<StageId>("saved");
  const [newJdUrl, setNewJdUrl] = useState("");
  const [newResumeVersion, setNewResumeVersion] = useState("");

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const { data: apps = [], isLoading } = useQuery<TrackerApplication[]>({
    queryKey: ["applications"],
    queryFn: api.tracker.list,
  });

  const { data: resumes = [] } = useQuery<ResumeVaultItem[]>({
    queryKey: ["resumes"],
    queryFn: api.resumes.list,
  });

  const getResumeLabel = (versionUsed?: string) => {
    if (!versionUsed) return null;
    const match = resumes.find((r) => r.title === versionUsed || r.id === versionUsed);
    return match ? match.title : versionUsed;
  };

  const openDetails = (app: TrackerApplication) => {
    setSelectedApp(app);
    setLocalNotes(app.notes || "");
  };

  const createMutation = useMutation({
    mutationFn: (data: Partial<TrackerApplication>) => api.tracker.create(data),
    onSuccess: (newApp) => {
      queryClient.setQueryData<TrackerApplication[]>(["applications"], (old = []) => [
        newApp,
        ...old,
      ]);
      notify.success("Application tracked");
      setIsAddOpen(false);
      resetAddForm();
    },
    onError: () => notify.error("Failed to add application"),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<TrackerApplication> }) =>
      api.tracker.update(id, data),
    onMutate: async ({ id, data }) => {
      await queryClient.cancelQueries({ queryKey: ["applications"] });
      const previousApps = queryClient.getQueryData<TrackerApplication[]>(["applications"]);
      queryClient.setQueryData<TrackerApplication[]>(["applications"], (old = []) =>
        old.map((a) => (a.id === id ? { ...a, ...data } : a))
      );
      if (selectedApp && selectedApp.id === id) {
        setSelectedApp((prev) => (prev ? { ...prev, ...data } : null));
      }
      return { previousApps };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousApps) {
        queryClient.setQueryData(["applications"], context.previousApps);
      }
      notify.error("Failed to update application");
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<TrackerApplication[]>(["applications"], (old = []) =>
        old.map((a) => (a.id === updated.id ? updated : a))
      );
      if (selectedApp && selectedApp.id === updated.id) {
        setSelectedApp(updated);
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.tracker.delete(id),
    onSuccess: (_, deletedId) => {
      queryClient.setQueryData<TrackerApplication[]>(["applications"], (old = []) =>
        old.filter((a) => a.id !== deletedId)
      );
      notify.success("Application removed");
      setSelectedApp(null);
      setDeleteConfirmOpen(false);
    },
    onError: () => notify.error("Failed to delete application"),
  });

  const resetAddForm = () => {
    setNewCompany("");
    setNewRole("");
    setNewLocation("");
    setNewStage("saved");
    setNewJdUrl("");
    setNewResumeVersion("");
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompany.trim() || !newRole.trim()) {
      notify.error("Company and role are required");
      return;
    }
    createMutation.mutate({
      company: newCompany.trim(),
      role: newRole.trim(),
      location: newLocation.trim() || undefined,
      stage: newStage,
      jd_url: newJdUrl.trim() || undefined,
      resume_version_used: newResumeVersion || undefined,
    });
  };

  const handleDragStart = (e: React.DragEvent, id: string) => {
    e.dataTransfer.setData("text/plain", id);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent, stageId: StageId) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverStage !== stageId) {
      setDragOverStage(stageId);
    }
  };

  const handleDrop = (e: React.DragEvent, targetStage: StageId) => {
    e.preventDefault();
    setDragOverStage(null);
    const id = e.dataTransfer.getData("text/plain");
    const app = apps.find((a) => a.id === id);
    if (!app || app.stage === targetStage) return;

    const prevStage = app.stage;
    updateMutation.mutate({ id, data: { stage: targetStage } });

    notify.success(`Moved to ${STAGES.find((s) => s.id === targetStage)?.label}`, {
      action: {
        label: "Undo",
        onClick: () => updateMutation.mutate({ id, data: { stage: prevStage } }),
      },
    });
  };

  const moveAppToStage = (id: string, direction: "prev" | "next") => {
    const app = apps.find((a) => a.id === id);
    if (!app) return;
    const currIdx = STAGES.findIndex((s) => s.id === app.stage);
    const newIdx = direction === "next" ? currIdx + 1 : currIdx - 1;
    if (newIdx < 0 || newIdx >= STAGES.length) return;

    const targetStage = STAGES[newIdx].id;
    const prevStage = app.stage;
    updateMutation.mutate({ id, data: { stage: targetStage } });

    notify.success(`Moved to ${STAGES[newIdx].label}`, {
      action: {
        label: "Undo",
        onClick: () => updateMutation.mutate({ id, data: { stage: prevStage } }),
      },
    });
  };

  const filteredApps = apps.filter((app) => {
    const q = searchTerm.toLowerCase();
    return (
      app.company.toLowerCase().includes(q) ||
      app.role.toLowerCase().includes(q) ||
      (app.location && app.location.toLowerCase().includes(q))
    );
  });

  const handleCloseDetails = () => {
    if (selectedApp && localNotes !== (selectedApp.notes || "")) {
      updateMutation.mutate({ id: selectedApp.id, data: { notes: localNotes } });
    }
    setSelectedApp(null);
  };

  const currentStage = STAGES[mobileStageIdx];
  const stageApps = filteredApps.filter((a) => a.stage === currentStage.id);

  function renderDialogs() {
    return (
      <>
        {/* Add Application Modal */}
        <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
          <DialogContent className="w-[94%] max-w-[460px] border-zinc-200 bg-white p-5 rounded-[8px] text-left">
            <DialogHeader className="space-y-1 border-b border-zinc-200 pb-3">
              <DialogTitle className="text-[15px] font-semibold text-zinc-950">
                Add application
              </DialogTitle>
              <DialogDescription className="text-[12px] text-zinc-500">
                Track a new job opportunity across your hiring stages.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleAddSubmit} className="space-y-3.5 mt-2">
              <div>
                <label className="text-[11px] font-medium text-zinc-600 block">
                  Company *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Stripe, Linear, Figma"
                  value={newCompany}
                  onChange={(e) => setNewCompany(e.target.value)}
                  className="w-full mt-1 h-9 px-2.5 border border-zinc-200 rounded-[6px] text-[13px] text-zinc-950 placeholder:text-zinc-400 outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/15 transition-all"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-zinc-600 block">
                  Role / title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Senior Frontend Engineer"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  className="w-full mt-1 h-9 px-2.5 border border-zinc-200 rounded-[6px] text-[13px] text-zinc-950 placeholder:text-zinc-400 outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/15 transition-all"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-zinc-600 block">
                    Location
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Remote, Bengaluru"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    className="w-full mt-1 h-9 px-2.5 border border-zinc-200 rounded-[6px] text-[13px] text-zinc-950 placeholder:text-zinc-400 outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/15 transition-all"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-zinc-600 block">
                    Initial stage
                  </label>
                  <select
                    value={newStage}
                    onChange={(e) => setNewStage(e.target.value as StageId)}
                    className="w-full mt-1 h-9 px-2.5 border border-zinc-200 rounded-[6px] text-[13px] text-zinc-950 outline-none focus:border-[#0f766e] bg-white"
                  >
                    {STAGES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-zinc-600 block">
                  Job URL
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={newJdUrl}
                  onChange={(e) => setNewJdUrl(e.target.value)}
                  className="w-full mt-1 h-9 px-2.5 border border-zinc-200 rounded-[6px] text-[13px] text-zinc-950 placeholder:text-zinc-400 outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/15 transition-all"
                />
              </div>

              {resumes.length > 0 && (
                <div>
                  <label className="text-[11px] font-medium text-zinc-600 block">
                    Resume used
                  </label>
                  <select
                    value={newResumeVersion}
                    onChange={(e) => setNewResumeVersion(e.target.value)}
                    className="w-full mt-1 h-9 px-2.5 border border-zinc-200 rounded-[6px] text-[13px] text-zinc-950 outline-none focus:border-[#0f766e] bg-white"
                  >
                    <option value="">None selected</option>
                    {resumes.map((r) => (
                      <option key={r.id} value={r.title}>
                        {r.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <DialogFooter className="pt-3 border-t border-zinc-200 flex-row gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="apps-btn"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="apps-btn apps-btn-primary"
                >
                  {createMutation.isPending ? "Saving…" : "Save application"}
                </button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Detail Modal */}
        <Dialog
          open={Boolean(selectedApp)}
          onOpenChange={(open) => {
            if (!open) handleCloseDetails();
          }}
        >
          <DialogContent className="w-[94%] max-w-[480px] border-zinc-200 bg-white p-5 rounded-[8px] text-left">
            {selectedApp && (
              <div className="space-y-4">
                <div className="flex items-start gap-3 border-b border-zinc-200 pb-3.5">
                  <CompanyLogo company={selectedApp.company} size={36} />
                  <div className="flex-1 min-w-0">
                    <DialogTitle className="text-[15px] font-semibold text-zinc-950 truncate">
                      {selectedApp.role}
                    </DialogTitle>
                    <p className="text-[12.5px] text-zinc-500 mt-0.5 m-0">
                      {selectedApp.company}
                      {selectedApp.location ? ` · ${selectedApp.location}` : ""}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-zinc-600 block mb-1.5">
                    Pipeline stage
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {STAGES.map((s) => {
                      const active = selectedApp.stage === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            if (active) return;
                            const prevStage = selectedApp.stage;
                            updateMutation.mutate({
                              id: selectedApp.id,
                              data: { stage: s.id },
                            });
                            notify.success(`Moved to ${s.label}`, {
                              action: {
                                label: "Undo",
                                onClick: () =>
                                  updateMutation.mutate({
                                    id: selectedApp.id,
                                    data: { stage: prevStage },
                                  }),
                              },
                            });
                          }}
                          className="h-7 px-2.5 rounded-[6px] text-[12px] font-medium border transition-colors cursor-pointer flex items-center gap-1.5"
                          style={
                            active
                              ? {
                                  background: s.bg,
                                  color: s.color,
                                  borderColor: s.color,
                                }
                              : {
                                  background: "#ffffff",
                                  color: "#52525b",
                                  borderColor: "#e4e4e7",
                                }
                          }
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ background: s.color }}
                          />
                          <span>{s.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {(selectedApp.resume_version_used || selectedApp.jd_url) && (
                  <div className="flex flex-wrap items-center gap-4 text-[12px] text-zinc-600 pt-0.5">
                    {selectedApp.resume_version_used && (
                      <div className="flex items-center gap-1.5">
                        <FileText size={13} className="text-zinc-400" />
                        <span>
                          Resume:{" "}
                          <strong className="font-medium text-zinc-900">
                            {getResumeLabel(selectedApp.resume_version_used)}
                          </strong>
                        </span>
                      </div>
                    )}
                    {selectedApp.jd_url && (
                      <a
                        href={selectedApp.jd_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#0f766e] hover:underline font-medium"
                      >
                        <span>View job posting</span>
                        <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-zinc-600 block">
                    Interview &amp; application notes
                  </label>
                  <Textarea
                    value={localNotes}
                    onChange={(e) => setLocalNotes(e.target.value)}
                    placeholder="Enter notes, interview details, or updates…"
                    className="text-[13px] min-h-[110px] resize-none rounded-[6px] border-zinc-200 bg-zinc-50/50 focus:bg-white"
                  />
                </div>

                <div className="pt-3 border-t border-zinc-200 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmOpen(true)}
                    className="apps-btn h-8 text-red-600 border-zinc-200 hover:bg-red-50 hover:border-red-200"
                  >
                    <Trash2 size={13} />
                    <span>Delete</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseDetails}
                    className="apps-btn apps-btn-primary h-8 px-4"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Delete Confirm */}
        <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
          <AlertDialogContent className="max-w-[360px] p-5 rounded-[8px] border-zinc-200 bg-white">
            <AlertDialogHeader className="text-left space-y-1.5">
              <AlertDialogTitle className="text-[15px] font-semibold text-zinc-950">
                Delete application?
              </AlertDialogTitle>
              <AlertDialogDescription className="text-[12.5px] text-zinc-500 leading-relaxed">
                Are you sure you want to remove this application from your tracker? This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="flex items-center justify-end gap-2 mt-4">
              <AlertDialogCancel className="apps-btn h-8 m-0">Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => selectedApp && deleteMutation.mutate(selectedApp.id)}
                className="apps-btn apps-btn-danger h-8 m-0"
              >
                Delete
              </AlertDialogAction>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      </>
    );
  }

  return (
    <m.div
      className="outly-apps"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: dur.normal, ease: ease.out }}
    >
      <div className="apps-shell">
        {/* Top Header Bar */}
        <header className="apps-topbar">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--apps-ink)] m-0">
              Applications
            </h1>
            {apps.length > 0 && (
              <>
                <span className="text-[var(--apps-border-strong)] select-none">/</span>
                <span className="text-[12.5px] text-[var(--apps-ink-3)] tabular-nums truncate">
                  {apps.length} tracked
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative flex items-center">
              <Search
                size={13}
                className="text-[var(--apps-ink-4)] absolute left-2.5 pointer-events-none"
              />
              <input
                type="text"
                aria-label="Search applications"
                placeholder="Search company or role…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="apps-search-input"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="absolute right-2 text-[var(--apps-ink-4)] hover:text-[var(--apps-ink)] cursor-pointer"
                  aria-label="Clear search"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsAddOpen(true)}
              className="apps-btn apps-btn-primary"
            >
              <Plus size={14} />
              <span className="hidden sm:inline">Add application</span>
              <span className="sm:hidden">Add</span>
            </button>
          </div>
        </header>

        {/* Subbar: View Mode Tabs / Mobile Stage Tabs + Stage Counters */}
        <div className="apps-subbar">
          {isMobile ? (
            <div className="apps-tabs" role="tablist" aria-label="Pipeline stage">
              {STAGES.map((stage, idx) => {
                const count = filteredApps.filter((a) => a.stage === stage.id).length;
                const active = idx === mobileStageIdx;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-active={active}
                    onClick={() => setMobileStageIdx(idx)}
                    className="apps-tab"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ background: stage.color }}
                    />
                    <span>{stage.label}</span>
                    <span className="text-[11px] text-[var(--apps-ink-4)] tabular-nums">
                      {count}
                    </span>
                    {active && (
                      <m.div
                        layoutId="apps-mobile-stage-tab"
                        className="apps-tab-indicator"
                        transition={{ duration: 0.16, ease: ease.out }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              <div className="apps-tabs" role="tablist" aria-label="Tracker layout">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "board"}
                  data-active={viewMode === "board"}
                  onClick={() => setViewMode("board")}
                  className="apps-tab"
                >
                  <LayoutGrid size={13} />
                  <span>Board</span>
                  {viewMode === "board" && (
                    <m.div
                      layoutId="apps-view-tab"
                      className="apps-tab-indicator"
                      transition={{ duration: 0.16, ease: ease.out }}
                    />
                  )}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "list"}
                  data-active={viewMode === "list"}
                  onClick={() => setViewMode("list")}
                  className="apps-tab"
                >
                  <List size={13} />
                  <span>List</span>
                  {viewMode === "list" && (
                    <m.div
                      layoutId="apps-view-tab"
                      className="apps-tab-indicator"
                      transition={{ duration: 0.16, ease: ease.out }}
                    />
                  )}
                </button>
              </div>

              <div className="hidden md:flex items-center gap-4 text-[11.5px] text-[var(--apps-ink-3)] shrink-0">
                {STAGES.map((stage) => {
                  const count = filteredApps.filter((a) => a.stage === stage.id).length;
                  return (
                    <span key={stage.id} className="inline-flex items-center gap-1.5">
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ background: stage.color }}
                      />
                      <span>{stage.label}</span>
                      <span className="tabular-nums font-medium text-[var(--apps-ink-2)]">
                        {count}
                      </span>
                    </span>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Workspace Body */}
        <div className="apps-body">
          {isLoading ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12 gap-2.5">
              <Loader2 size={18} className="animate-spin text-[var(--apps-accent)]" />
              <p className="text-[12.5px] text-[var(--apps-ink-3)] m-0">
                Loading applications…
              </p>
            </div>
          ) : apps.length === 0 ? (
            <m.div
              key="apps-empty"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: dur.normal, ease: ease.out }}
              className="flex-1 flex flex-col items-center justify-center p-8 text-center"
            >
              <AppsEmptyIllustration />
              <h2 className="text-[14px] font-semibold text-[var(--apps-ink)] mt-2 m-0">
                No applications yet
              </h2>
              <p className="text-[12px] text-[var(--apps-ink-3)] mt-1 max-w-xs leading-relaxed m-0">
                Track every job you apply to — from saved to offer.
              </p>
              <button
                type="button"
                onClick={() => setIsAddOpen(true)}
                className="apps-btn apps-btn-primary mt-4"
              >
                <Plus size={14} />
                <span>Add your first application</span>
              </button>
            </m.div>
          ) : isMobile ? (
            <div className="flex-1 divide-y divide-[var(--apps-border)]">
              {stageApps.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-[13px] font-medium text-[var(--apps-ink)] m-0">
                    No applications in {currentStage.label}
                  </p>
                  <p className="text-[12px] text-[var(--apps-ink-3)] mt-1 m-0">
                    Add an application or switch pipeline stages above.
                  </p>
                </div>
              ) : (
                <AnimatePresence mode="popLayout">
                  {stageApps.map((app) => (
                    <m.div
                      key={app.id}
                      layout
                      layoutId={`app-card-${app.id}`}
                      transition={spring.snappy}
                      className="p-4 bg-white"
                    >
                      <div
                        className="flex items-start gap-3 cursor-pointer"
                        onClick={() => openDetails(app)}
                      >
                        <CompanyLogo company={app.company} size={30} />
                        <div className="flex-1 min-w-0">
                          <h3 className="text-[13px] font-semibold text-[var(--apps-ink)] truncate m-0">
                            {app.role}
                          </h3>
                          <p className="text-[12px] text-[var(--apps-ink-3)] mt-0.5 truncate m-0">
                            {app.company} · {getRelativeTime(app.createdAt || (app as any).created_at)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-[var(--apps-border)]">
                        <button
                          type="button"
                          onClick={() => moveAppToStage(app.id, "prev")}
                          disabled={mobileStageIdx === 0}
                          className="apps-btn flex-1 h-7 text-[11.5px]"
                        >
                          <ChevronLeft size={13} />
                          <span>Prev</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => moveAppToStage(app.id, "next")}
                          disabled={mobileStageIdx === STAGES.length - 1}
                          className="apps-btn flex-1 h-7 text-[11.5px]"
                        >
                          <span>Next</span>
                          <ChevronRight size={13} />
                        </button>
                      </div>
                    </m.div>
                  ))}
                </AnimatePresence>
              )}
            </div>
          ) : viewMode === "list" ? (
            <div className="apps-list-scroll">
              {filteredApps.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-[13px] font-medium text-[var(--apps-ink)] m-0">
                    No matching applications
                  </p>
                  <p className="text-[12px] text-[var(--apps-ink-3)] mt-1 m-0">
                    Try adjusting your search query.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--apps-border)]">
                  {filteredApps.map((app) => {
                    const stageMeta =
                      STAGES.find((s) => s.id === app.stage) || STAGES[0];
                    const resumeLabel = getResumeLabel(app.resume_version_used);
                    return (
                      <div
                        key={app.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => openDetails(app)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openDetails(app);
                          }
                        }}
                        className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-[var(--apps-subtle)] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <CompanyLogo company={app.company} size={26} />
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-[var(--apps-ink)] truncate m-0">
                              {app.role}
                            </p>
                            <p className="text-[12px] text-[var(--apps-ink-3)] truncate m-0">
                              {app.company}
                              {app.location ? ` · ${app.location}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          {resumeLabel && (
                            <span className="hidden md:inline text-[11.5px] text-[var(--apps-ink-3)] max-w-[160px] truncate">
                              {resumeLabel}
                            </span>
                          )}
                          <span className="hidden sm:inline text-[11.5px] text-[var(--apps-ink-4)] tabular-nums">
                            {formatCardDate(app.createdAt || (app as any).created_at)}
                          </span>
                          <span
                            className="inline-flex items-center gap-1.5 h-6 px-2 rounded-[5px] text-[11px] font-medium border"
                            style={{
                              background: stageMeta.bg,
                              color: stageMeta.color,
                              borderColor: `${stageMeta.color}30`,
                            }}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ background: stageMeta.color }}
                            />
                            {stageMeta.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="apps-board">
              {STAGES.map((stage) => {
                const columnApps = filteredApps.filter((a) => a.stage === stage.id);
                const isOver = dragOverStage === stage.id;
                return (
                  <div
                    key={stage.id}
                    data-drag-over={isOver}
                    onDragOver={(e) => handleDragOver(e, stage.id)}
                    onDragLeave={() => setDragOverStage(null)}
                    onDrop={(e) => handleDrop(e, stage.id)}
                    className="apps-col"
                  >
                    <div className="apps-col-header select-none">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ background: stage.color }}
                        />
                        <span className="text-[12.5px] font-semibold text-[var(--apps-ink)]">
                          {stage.label}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-[var(--apps-ink-3)] tabular-nums">
                        {String(columnApps.length).padStart(2, "0")}
                      </span>
                    </div>

                    <div className="apps-col-list">
                      {columnApps.length === 0 ? (
                        <div className="flex-1 flex items-center justify-center text-[11.5px] text-[var(--apps-ink-4)] select-none text-center px-2">
                          Drop here
                        </div>
                      ) : (
                        <AnimatePresence mode="popLayout">
                          {columnApps.map((app) => {
                            const resumeLabel = getResumeLabel(app.resume_version_used);
                            const displayTime = getRelativeTime(
                              app.createdAt || (app as any).created_at
                            );
                            const displayDate = formatCardDate(
                              app.createdAt || (app as any).created_at
                            );
                            return (
                              <m.div
                                key={app.id}
                                layout
                                layoutId={`app-card-${app.id}`}
                                transition={spring.snappy}
                                draggable
                                onDragStart={(e) => handleDragStart(e as any, app.id)}
                                onClick={() => openDetails(app)}
                                className="apps-card"
                              >
                                <div className="flex items-start gap-2.5">
                                  <CompanyLogo company={app.company} size={22} />
                                  <div className="min-w-0 flex-1">
                                    <h3 className="text-[12.5px] font-semibold text-[var(--apps-ink)] leading-snug truncate m-0">
                                      {app.role}
                                    </h3>
                                    <p className="text-[11.5px] text-[var(--apps-ink-3)] truncate mt-0.5 m-0">
                                      {app.company} · {displayTime}
                                    </p>
                                  </div>
                                </div>

                                {(displayDate || resumeLabel || app.notes) && (
                                  <div className="flex items-center justify-between text-[10.5px] text-[var(--apps-ink-4)] mt-2.5 pt-2 border-t border-[var(--apps-border)]">
                                    <span>{displayDate}</span>
                                    <span className="max-w-[110px] truncate text-right">
                                      {resumeLabel || (app.notes ? "Notes" : "")}
                                    </span>
                                  </div>
                                )}
                              </m.div>
                            );
                          })}
                        </AnimatePresence>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {renderDialogs()}
    </m.div>
  );
}
