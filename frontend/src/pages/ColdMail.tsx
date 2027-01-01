import { useState, useRef, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { m, AnimatePresence } from "motion/react";
import { dur, ease } from "@/lib/motion-tokens";
import { notify as toast } from "@/lib/notify";
import { api, type Company } from "@/lib/api";
import { StatusBadge } from "@/components/StatusBadge";
import ColdMailEmptyIllustration from "@/components/ColdMailEmptyIllustration";
import AiErrorModal from "@/components/AiErrorModal";
import gmailLogo from "@/assets/logos/google-gmail.svg";
import {
  Mail,
  Plus,
  Check,
  SkipForward,
  Send,
  RefreshCw,
  ChevronLeft,
  Building2,
  ExternalLink,
  Trash2,
  Edit,
  Copy,
  Loader2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import "./ColdMail.css";

const pipelineOrder = [
  "pending",
  "scraped",
  "mail_generated",
  "approved",
  "mail_sent",
];

type StatusFilter = "all" | "pending" | "mail_generated" | "approved" | "sent" | "replied";

const GmailIcon = () => (
  <img src={gmailLogo} alt="Gmail" className="h-4 w-4 shrink-0 object-contain" />
);

export default function ColdMailPage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selected, setSelected] = useState<string | null>(
    () => sessionStorage.getItem("cm_selected") || null
  );
  const [mainMode, setMainMode] = useState<"manual" | "csv">(
    () => (sessionStorage.getItem("cm_mainMode") as "manual" | "csv") || "manual"
  );

  useEffect(() => {
    if (mainMode === "csv") {
      const existing = document.querySelector('script[src*="dotlottie-wc"]');
      if (!existing) {
        const s = document.createElement("script");
        s.src = "https://unpkg.com/@lottiefiles/dotlottie-wc@0.9.14/dist/dotlottie-wc.js";
        s.type = "module";
        document.head.appendChild(s);
      }
    }
  }, [mainMode]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [isAdding, setIsAdding] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    () => sessionStorage.getItem("cm_selectedVariantId") || "primary"
  );
  const [showFollowUps, setShowFollowUps] = useState<boolean>(
    () => sessionStorage.getItem("cm_showFollowUps") === "true"
  );
  const [newCompany, setNewCompany] = useState<Partial<Company>>({
    company_name: "",
    website_url: "",
    hr_email: "",
    role: "Software Development Engineer",
    target_person_name: "",
    target_person_role: "",
    key_skills: "React, TypeScript, Node.js",
    experience_level: "",
    sender_name: "",
    sender_location: "",
    personalization_hook: "",
  });
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [generationStep, setGenerationStep] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState<Partial<Company>>({});
  const [deleteTarget, setDeleteTarget] = useState<Company | null>(null);
  const [showAiErrorModal, setShowAiErrorModal] = useState(false);

  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 1024);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState<boolean>(
    () => sessionStorage.getItem("cm_mobileDetailsOpen") === "true"
  );

  useEffect(() => {
    if (selected !== null) {
      sessionStorage.setItem("cm_selected", selected.toString());
    } else {
      sessionStorage.removeItem("cm_selected");
    }
  }, [selected]);

  useEffect(() => {
    sessionStorage.setItem("cm_mainMode", mainMode);
  }, [mainMode]);

  useEffect(() => {
    sessionStorage.setItem("cm_selectedVariantId", selectedVariantId);
  }, [selectedVariantId]);

  useEffect(() => {
    sessionStorage.setItem("cm_showFollowUps", showFollowUps ? "true" : "false");
  }, [showFollowUps]);

  useEffect(() => {
    sessionStorage.setItem("cm_mobileDetailsOpen", mobileDetailsOpen ? "true" : "false");
  }, [mobileDetailsOpen]);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      if (!mobile) {
        setMobileDetailsOpen(false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: api.settings.get,
  });

  const {
    data: companies = [],
    isLoading,
    isError: companiesQueryError,
    refetch: refetchCompanies,
  } = useQuery({
    queryKey: ["coldmail", "companies"],
    queryFn: api.coldmail.companies,
    refetchInterval: 30000,
  });

  const counts = useMemo(
    () => ({
      pending: companies.filter((c: Company) => c.status === "pending").length,
      generated: companies.filter((c: Company) => c.status === "mail_generated").length,
      approved: companies.filter((c: Company) => c.status === "approved").length,
      sent: companies.filter((c: Company) => ["mail_sent", "replied"].includes(c.status)).length,
      replied: companies.filter((c: Company) => c.status === "replied").length,
    }),
    [companies]
  );

  const filteredCompanies = useMemo(() => {
    if (statusFilter === "all") return companies;
    if (statusFilter === "sent") {
      return companies.filter((c: Company) => ["mail_sent", "replied"].includes(c.status));
    }
    return companies.filter((c: Company) => c.status === statusFilter);
  }, [companies, statusFilter]);

  const selectedCompany =
    companies.find((c: Company) => String(c.id) === String(selected)) ??
    (isMobile && mobileDetailsOpen ? filteredCompanies[0] || companies[0] : undefined);

  const showMobileDetails = isMobile && mobileDetailsOpen && Boolean(selectedCompany);

  useEffect(() => {
    const selectedExists = filteredCompanies.some(
      (company: Company) => String(company.id) === String(selected)
    );
    if (filteredCompanies.length > 0 && !selectedExists) {
      setSelected(String(filteredCompanies[0].id));
    }
  }, [filteredCompanies, selected]);

  const parsedVariants = useMemo(() => {
    if (!selectedCompany) return [];
    const list: {
      id: string;
      variant_name: string;
      subject: string;
      body: string;
      angle?: string;
    }[] = [];

    let rawData: any = null;
    if (selectedCompany.generated_variants_json) {
      try {
        rawData = JSON.parse(selectedCompany.generated_variants_json);
      } catch (e) {
        console.error("Variants parse error:", e);
      }
    }

    const rawVariants = rawData?.variants || (Array.isArray(rawData) ? rawData : null);

    if (Array.isArray(rawVariants) && rawVariants.length > 0) {
      const hasPrimary = rawVariants.some(
        (v: any) =>
          v.id === "primary" ||
          v.variant_name?.toLowerCase().includes("recommended") ||
          v.variant_name?.toLowerCase().includes("primary")
      );
      if (!hasPrimary && selectedCompany.generated_mail) {
        list.push({
          id: "primary",
          variant_name: "Option 1: Recommended",
          subject: selectedCompany.generated_subject || "",
          body: selectedCompany.generated_mail || "",
          angle: "Balanced value proposition tailored to company profile.",
        });
      }
      rawVariants.forEach((v: any, idx: number) => {
        list.push({
          id: v.id || `variant_${idx + 1}`,
          variant_name: v.variant_name || `Option ${list.length + 1}`,
          subject: v.subject || selectedCompany.generated_subject || "",
          body: v.body || "",
          angle: v.angle || "",
        });
      });
    } else if (rawData?.formal || rawData?.casual || rawData?.short) {
      if (rawData.formal) {
        list.push({
          id: "formal",
          variant_name: "Formal Tone",
          subject: rawData.formal.subject_options?.[0] || selectedCompany.generated_subject || "",
          body: rawData.formal.body || "",
          angle: "Professional and structured tone, ideal for enterprise teams.",
        });
      }
      if (rawData.casual) {
        list.push({
          id: "casual",
          variant_name: "Casual Tone",
          subject: rawData.casual.subject_options?.[0] || selectedCompany.generated_subject || "",
          body: rawData.casual.body || "",
          angle: "Conversational peer-to-peer outreach, great for startups.",
        });
      }
      if (rawData.short) {
        list.push({
          id: "short",
          variant_name: "Short & Punchy",
          subject: rawData.short.subject_options?.[0] || selectedCompany.generated_subject || "",
          body: rawData.short.body || "",
          angle: "Under 75 words, quick to read on mobile devices.",
        });
      }
    }

    if (list.length === 0 && selectedCompany.generated_mail) {
      list.push({
        id: "primary",
        variant_name: "Option 1: Recommended",
        subject: selectedCompany.generated_subject || "",
        body: selectedCompany.generated_mail || "",
        angle: "Personalized outreach based on company research and candidate skills.",
      });
    }

    return list;
  }, [selectedCompany]);

  useEffect(() => {
    if (parsedVariants.length > 0) {
      const exists = parsedVariants.some((v) => v.id === selectedVariantId);
      if (!exists) {
        setSelectedVariantId(parsedVariants[0].id);
      }
    }
  }, [parsedVariants, selectedVariantId]);

  const activeVariant =
    parsedVariants.find((v) => v.id === selectedVariantId) ||
    parsedVariants[0] || {
      id: "primary",
      variant_name: "Option 1: Recommended",
      subject: selectedCompany?.generated_subject || "",
      body: selectedCompany?.generated_mail || "",
      angle: "",
    };

  const isCurrentActiveEmail =
    Boolean(selectedCompany?.generated_mail) &&
    ((activeVariant.body && selectedCompany?.generated_mail?.trim() === activeVariant.body.trim()) ||
      parsedVariants.length <= 1);

  useEffect(() => {
    if (!settings) return;
    setNewCompany((current) => ({
      ...current,
      role: settings.target_role || current.role || "Software Development Engineer",
      key_skills: settings.skills || current.key_skills || "React, TypeScript, Node.js",
      experience_level: settings.experience || current.experience_level || "",
      sender_name: settings.full_name || current.sender_name || "",
      sender_location:
        settings.target_cities?.split(",")[0]?.trim() || current.sender_location || "",
    }));
  }, [settings]);

  const uploadMutation = useMutation({
    mutationFn: (file: File) => api.coldmail.uploadCsv(file),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["coldmail"] });
      toast.success(`Imported ${data.imported} companies`);
    },
    onError: (e) => toast.error(String(e)),
  });

  const createMutation = useMutation({
    mutationFn: api.coldmail.create,
    onSuccess: (data: any, variables) => {
      const companyId = String(data?.id ?? "");
      if (companyId) {
        const createdCompany: Company = {
          id: companyId,
          company_name: variables.company_name,
          role: variables.role || "Software Development Engineer",
          hr_email: variables.hr_email,
          linkedin_url: variables.linkedin_url ?? null,
          website_url: variables.website_url ?? null,
          target_person_name: variables.target_person_name ?? null,
          target_person_role: variables.target_person_role ?? null,
          key_skills: variables.key_skills ?? null,
          experience_level: variables.experience_level ?? null,
          sender_name: variables.sender_name ?? null,
          sender_location: variables.sender_location ?? null,
          status: "pending",
          scraped_context: null,
          generated_subject: null,
          generated_mail: null,
          personalization_hook: variables.personalization_hook ?? null,
          sent_at: null,
          reply_detected_at: null,
          followup_status: null,
          followup_sent_at: null,
          created_at: new Date().toISOString(),
        };
        queryClient.setQueryData<Company[]>(["coldmail", "companies"], (current = []) => [
          createdCompany,
          ...current.filter((company) => String(company.id) !== companyId),
        ]);
        setSelected(companyId);
      }
      queryClient.invalidateQueries({ queryKey: ["coldmail"] });
      setStatusFilter("all");
      setIsAdding(false);
      if (companyId && isMobile) setMobileDetailsOpen(true);
      setNewCompany({
        company_name: "",
        website_url: "",
        hr_email: "",
        role: settings?.target_role || "Software Development Engineer",
        target_person_name: "",
        target_person_role: "",
        key_skills: settings?.skills || "React, TypeScript, Node.js",
        experience_level: settings?.experience || "",
        sender_name: settings?.full_name || "",
        sender_location: settings?.target_cities?.split(",")[0]?.trim() || "",
        personalization_hook: "",
      });
      toast.success("Lead added");
    },
    onError: (e) => toast.error(String(e)),
  });

  const approveAllMutation = useMutation({
    mutationFn: () => api.coldmail.approveAll(),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["coldmail"] });
      toast.success(`Approved ${data.approved} mails`);
    },
    onError: (e) => toast.error(String(e)),
  });

  const approveSingleMutation = useMutation({
    mutationFn: (id: string) => api.coldmail.approve(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coldmail"] });
      toast.success("Email approved");
    },
    onError: (e) => toast.error(String(e)),
  });

  const sendApprovedMutation = useMutation({
    mutationFn: () => api.coldmail.sendApproved(),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["coldmail"] });
      const result = `${data.sent} sent, ${data.failed} failed`;
      if (data.failed > 0 && data.sent === 0) {
        toast.error(`${result}. Check email configuration and lead error details.`);
      } else if (data.failed > 0) {
        toast.error(`${result}; ${data.remainingApproved} still approved.`);
      } else {
        toast.success(
          `${result}${data.remainingApproved > 0 ? `; ${data.remainingApproved} still approved` : ""}.`
        );
      }
    },
    onError: (e) => toast.error(String(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.coldmail.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coldmail"] });
      if (selected && companies.find((c: Company) => c.id === selected)) {
        setSelected(null);
      }
      toast.success("Lead deleted");
    },
    onError: (e) => toast.error(String(e)),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Company> }) =>
      api.coldmail.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coldmail"] });
      toast.success("Draft updated");
    },
    onError: (e) => toast.error(String(e)),
  });

  const getCurrentStepIndex = (status: string) => {
    const idx = pipelineOrder.indexOf(status);
    return idx === -1 ? 0 : idx;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadMutation.mutate(file);
    e.target.value = "";
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate(newCompany);
  };

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    deleteMutation.mutate(deleteTarget.id);
    setDeleteTarget(null);
  };

  function cleanDraft(draft: string, company?: Company | null): string {
    if (!draft) return "";
    let text = draft.trim();
    text = text.replace(/([.!?])([A-Z])/g, "$1\n\n$2");
    text = text.replace(/\r\n/g, "\n");
    text = text.replace(/^(subject:.*?\n+|body:\s*)+/gi, "");

    const seen = new Set<string>();
    const uniqueParas = text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter((p) => {
        if (!p || seen.has(p)) return false;
        seen.add(p);
        return true;
      });

    let formatted = uniqueParas.join("\n\n");
    const hasGreeting = /^(hi|hey|hello|dear)\b/i.test(formatted.trim());
    if (!hasGreeting) {
      const recipient =
        company?.target_person_name?.trim() ||
        (company?.company_name ? `${company.company_name} Team` : "Hiring Team");
      formatted = `Hi ${recipient},\n\n${formatted}`;
    }

    const hasSignOff = /(best regards|warm regards|kind regards|regards|sincerely|best,)\s*\n?/i.test(
      formatted
    );
    if (!hasSignOff) {
      const sender =
        company?.sender_name?.trim() || settings?.full_name?.trim() || "Applicant";
      const location =
        company?.sender_location?.trim() ||
        settings?.target_cities?.split(",")[0]?.trim() ||
        "";
      formatted = `${formatted}\n\nBest regards,\n${sender}${location ? `\n${location}` : ""}`;
    }

    return formatted;
  }

  const openEditModal = (company: Company) => {
    setEditData({
      company_name: company.company_name,
      generated_subject: company.generated_subject || "",
      generated_mail: cleanDraft(company.generated_mail || "", company),
      personalization_hook: company.personalization_hook || "",
    });
    setIsEditing(true);
  };

  let variantsData: any = null;
  if (selectedCompany?.generated_variants_json) {
    try {
      variantsData = JSON.parse(selectedCompany.generated_variants_json);
    } catch {
      variantsData = null;
    }
  }

  const displayedSubject = activeVariant.subject || selectedCompany?.generated_subject || "";
  const displayedBody = activeVariant.body || selectedCompany?.generated_mail || "";

  const statusChips: { id: StatusFilter; label: string; count: number }[] = [
    { id: "all", label: "All", count: companies.length },
    { id: "pending", label: "Pending", count: counts.pending },
    { id: "mail_generated", label: "Generated", count: counts.generated },
    { id: "approved", label: "Approved", count: counts.approved },
    { id: "sent", label: "Sent", count: counts.sent },
    { id: "replied", label: "Replied", count: counts.replied },
  ];

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent className="border-[var(--cm-border)] bg-white max-w-[360px] p-5 rounded-[8px] gap-0">
          <AlertDialogHeader className="pb-0 space-y-1.5 text-left">
            <AlertDialogTitle className="text-[15px] font-semibold text-zinc-950">
              Delete lead?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[12.5px] text-zinc-500 leading-relaxed">
              {deleteTarget
                ? `This will permanently remove ${deleteTarget.company_name} from your cold mail pipeline.`
                : "This will permanently remove this lead from your cold mail pipeline."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex items-center justify-end gap-2 mt-5">
            <AlertDialogCancel className="cm-btn m-0 h-8">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="cm-btn cm-btn-danger h-8 m-0"
              onClick={handleDeleteConfirm}
            >
              Delete
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      {/* Add Company Data Modal */}
      <Dialog open={isAdding} onOpenChange={setIsAdding}>
        <DialogContent className="w-[94%] max-w-[480px] border-[var(--cm-border)] bg-white p-5 rounded-[8px] max-h-[calc(var(--visual-viewport-height,100dvh)-2rem)] sm:max-h-[88vh] overflow-y-auto modal-scroll">
          <DialogHeader className="flex flex-col items-start text-left space-y-1 border-b border-zinc-200 pb-3">
            <DialogTitle className="text-[15px] font-semibold text-zinc-950">
              Add company data
            </DialogTitle>
            <DialogDescription className="text-[12px] text-zinc-500">
              Enter target hiring company and recruiter contact details.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3.5 py-2 text-[12.5px]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-zinc-600 block">
                  Company name *
                </label>
                <input
                  required
                  placeholder="e.g. Linear"
                  className="w-full rounded-[6px] border border-zinc-200 bg-white px-2.5 text-[13px] outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/15 text-zinc-950 placeholder:text-zinc-400 h-9 transition-all"
                  value={newCompany.company_name}
                  onChange={(e) =>
                    setNewCompany({ ...newCompany, company_name: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-zinc-600 block">
                  Target email *
                </label>
                <input
                  required
                  type="email"
                  placeholder="recruiter@company.com"
                  className="w-full rounded-[6px] border border-zinc-200 bg-white px-2.5 text-[13px] outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/15 text-zinc-950 placeholder:text-zinc-400 h-9 transition-all"
                  value={newCompany.hr_email}
                  onChange={(e) =>
                    setNewCompany({ ...newCompany, hr_email: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-zinc-600 block">
                  Contact name
                </label>
                <input
                  placeholder="Hiring lead name"
                  className="w-full rounded-[6px] border border-zinc-200 bg-white px-2.5 text-[13px] outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/15 text-zinc-950 placeholder:text-zinc-400 h-9 transition-all"
                  value={newCompany.target_person_name || ""}
                  onChange={(e) =>
                    setNewCompany({ ...newCompany, target_person_name: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-zinc-600 block">
                  Contact role
                </label>
                <input
                  placeholder="e.g. Engineering Manager"
                  className="w-full rounded-[6px] border border-zinc-200 bg-white px-2.5 text-[13px] outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/15 text-zinc-950 placeholder:text-zinc-400 h-9 transition-all"
                  value={newCompany.target_person_role || ""}
                  onChange={(e) =>
                    setNewCompany({ ...newCompany, target_person_role: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-600 block">
                Website URL (optional)
              </label>
              <input
                type="url"
                placeholder="https://company.com"
                className="w-full rounded-[6px] border border-zinc-200 bg-white px-2.5 text-[13px] outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/15 text-zinc-950 placeholder:text-zinc-400 h-9 transition-all"
                value={newCompany.website_url || ""}
                onChange={(e) =>
                  setNewCompany({ ...newCompany, website_url: e.target.value })
                }
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-600 block">
                Personalization hook / note (optional)
              </label>
              <textarea
                rows={2}
                placeholder="Specific product, team, or technical context..."
                className="w-full rounded-[6px] border border-zinc-200 bg-white p-2.5 text-[13px] outline-none focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/15 text-zinc-950 placeholder:text-zinc-400 resize-none min-h-[64px] transition-all"
                value={newCompany.personalization_hook || ""}
                onChange={(e) =>
                  setNewCompany({ ...newCompany, personalization_hook: e.target.value })
                }
              />
            </div>

            <DialogFooter className="flex flex-row gap-2 justify-end border-t border-zinc-200 pt-3 mt-4">
              <button
                type="button"
                className="cm-btn"
                onClick={() => setIsAdding(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="cm-btn cm-btn-primary"
              >
                {createMutation.isPending ? "Adding…" : "Add company"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Mail & Details Dialog */}
      <Dialog open={isEditing} onOpenChange={setIsEditing}>
        <DialogContent className="max-h-[calc(var(--visual-viewport-height,100dvh)-2rem)] sm:max-h-[88vh] overflow-y-auto modal-scroll w-[95%] sm:max-w-[640px] rounded-[8px] bg-white border-zinc-200 p-5">
          <DialogHeader className="border-b border-zinc-200 pb-3 text-left">
            <DialogTitle className="text-[15px] font-semibold text-zinc-950">
              Edit outreach draft
            </DialogTitle>
            <DialogDescription className="text-[12px] text-zinc-500">
              Refine the subject, body, or personalization context before approving or drafting.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5 py-2">
            <div className="space-y-1">
              <Label className="text-[11px] font-medium text-zinc-600">Company name</Label>
              <Input
                className="rounded-[6px] border-zinc-200 h-9 text-[13px]"
                value={editData.company_name || ""}
                onChange={(e) => setEditData({ ...editData, company_name: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-medium text-zinc-600">Subject</Label>
              <Input
                className="rounded-[6px] border-zinc-200 h-9 text-[13px]"
                value={editData.generated_subject || ""}
                onChange={(e) => setEditData({ ...editData, generated_subject: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-medium text-zinc-600">Email body</Label>
              <Textarea
                className="min-h-[240px] font-sans text-[13px] leading-relaxed rounded-[6px] border-zinc-200"
                value={editData.generated_mail || ""}
                onChange={(e) => setEditData({ ...editData, generated_mail: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-medium text-zinc-600">Personalization hook</Label>
              <Input
                className="rounded-[6px] border-zinc-200 h-9 text-[13px]"
                value={editData.personalization_hook || ""}
                onChange={(e) =>
                  setEditData({ ...editData, personalization_hook: e.target.value })
                }
              />
            </div>
          </div>
          <DialogFooter className="flex-row gap-2 justify-end pt-3 border-t border-zinc-200">
            <button type="button" className="cm-btn" onClick={() => setIsEditing(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="cm-btn cm-btn-primary"
              onClick={() => {
                if (!selectedCompany) return;
                updateMutation.mutate({ id: selectedCompany.id, data: editData });
                setIsEditing(false);
              }}
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? "Saving…" : "Save changes"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Main Workspace Frame */}
      <m.div
        className="outly-coldmail"
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: dur.normal, ease: ease.out }}
      >
        <div className="cm-shell">
          {/* Top Header */}
          <header className="cm-topbar">
            <div className="flex items-center gap-3 min-w-0">
              <h1 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--cm-ink)] m-0">
                Cold Mail
              </h1>
              {mainMode === "manual" && selectedCompany && (
                <>
                  <span className="text-[var(--cm-border-strong)] select-none">/</span>
                  <span className="text-[12.5px] text-[var(--cm-ink-3)] truncate">
                    {selectedCompany.company_name}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {mainMode === "manual" && companies.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => approveAllMutation.mutate()}
                    disabled={counts.generated === 0 || approveAllMutation.isPending}
                    className="cm-btn hidden sm:inline-flex"
                  >
                    <Check size={13} className="text-[var(--cm-accent)]" />
                    <span>Approve all</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => sendApprovedMutation.mutate()}
                    disabled={counts.approved === 0 || sendApprovedMutation.isPending}
                    className="cm-btn hidden sm:inline-flex"
                  >
                    <Send size={13} />
                    <span>Send approved</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setIsAdding(true)}
                className="cm-btn cm-btn-primary"
              >
                <Plus size={14} />
                <span>Add company</span>
              </button>
            </div>
          </header>

          {/* Subbar: Mode Tabs + Inline Status Filter */}
          <div className="cm-subbar">
            <div className="cm-tabs" role="tablist" aria-label="Outreach mode">
              <button
                type="button"
                role="tab"
                aria-selected={mainMode === "manual"}
                data-active={mainMode === "manual"}
                onClick={() => setMainMode("manual")}
                className="cm-tab"
              >
                <span>Manual outreach</span>
                <span className="text-[11px] text-[var(--cm-ink-4)] tabular-nums">
                  {companies.length}
                </span>
                {mainMode === "manual" && (
                  <m.div
                    layoutId="cm-mode-tab"
                    className="cm-tab-indicator"
                    transition={{ duration: 0.16, ease: ease.out }}
                  />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mainMode === "csv"}
                data-active={mainMode === "csv"}
                onClick={() => setMainMode("csv")}
                className="cm-tab"
              >
                <span>CSV bulk import</span>
                {mainMode === "csv" && (
                  <m.div
                    layoutId="cm-mode-tab"
                    className="cm-tab-indicator"
                    transition={{ duration: 0.16, ease: ease.out }}
                  />
                )}
              </button>
            </div>

            {mainMode === "manual" && (
              <div className="cm-filter-strip" aria-label="Filter pipeline by status">
                {statusChips.map((chip) => {
                  const active = statusFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      data-active={active}
                      onClick={() => setStatusFilter(chip.id)}
                      className="cm-filter-chip"
                    >
                      <span>{chip.label}</span>
                      <span className="tabular-nums text-[var(--cm-ink-4)]">{chip.count}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Workspace Body */}
          <div className="cm-body">
            <AnimatePresence mode="wait">
              {mainMode === "csv" ? (
                <m.div
                  key="csv-mode"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: dur.normal, ease: ease.out }}
                  className="flex-1 flex flex-col items-center justify-center p-8 text-center"
                >
                  <dotlottie-wc
                    src="https://lottie.host/675a6e97-8b37-4b95-925a-fe86629539f8/xtVl1jJ2z3.lottie"
                    style={{ width: "min(75vw, 280px)", height: "min(75vw, 280px)" }}
                    autoplay
                    loop
                  />
                  <h2 className="text-[14px] font-semibold text-[var(--cm-ink)] mt-2 m-0">
                    CSV bulk outreach coming soon
                  </h2>
                  <p className="text-[12px] text-[var(--cm-ink-3)] mt-1 max-w-sm leading-relaxed m-0">
                    We're polishing CSV import and campaign scheduling for high-volume recruiter outreach. Use Manual outreach in the meantime.
                  </p>
                  <button
                    type="button"
                    onClick={() => setMainMode("manual")}
                    className="cm-btn mt-4"
                  >
                    Back to manual outreach
                  </button>
                </m.div>
              ) : isLoading ? (
                <m.div
                  key="loading-mode"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-2.5"
                >
                  <Loader2 size={18} className="animate-spin text-[var(--cm-accent)]" />
                  <p className="text-[12.5px] text-[var(--cm-ink-3)] m-0">
                    Loading cold mail pipeline…
                  </p>
                </m.div>
              ) : (
                <m.div
                  key="manual-mode"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: dur.fast, ease: ease.out }}
                  className="cm-split"
                >
                  {/* Left Rail: Company Pipeline */}
                  {(!isMobile || !showMobileDetails) && (
                    <div className="cm-list-pane">
                      {companies.length > 0 && isMobile && (
                        <div className="px-3 py-2 border-b border-[var(--cm-border)] bg-[var(--cm-subtle)] flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => approveAllMutation.mutate()}
                            disabled={counts.generated === 0 || approveAllMutation.isPending}
                            className="cm-btn flex-1 h-7 text-[11.5px]"
                          >
                            <Check size={12} className="text-[var(--cm-accent)]" />
                            <span>Approve all</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => sendApprovedMutation.mutate()}
                            disabled={counts.approved === 0 || sendApprovedMutation.isPending}
                            className="cm-btn flex-1 h-7 text-[11.5px]"
                          >
                            <Send size={12} />
                            <span>Send approved</span>
                          </button>
                        </div>
                      )}

                      {companies.length === 0 && companiesQueryError ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                          <Building2 size={24} className="text-[var(--cm-ink-4)] mb-2" />
                          <p className="text-[13px] font-medium text-[var(--cm-ink)] m-0">
                            Couldn’t load companies
                          </p>
                          <p className="text-[12px] text-[var(--cm-ink-3)] mt-1 m-0">
                            The company list is temporarily unavailable.
                          </p>
                          <button
                            type="button"
                            onClick={() => void refetchCompanies()}
                            className="cm-btn mt-3 h-8"
                          >
                            Retry
                          </button>
                        </div>
                      ) : filteredCompanies.length === 0 ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                          <Building2 size={24} className="text-[var(--cm-ink-4)] mb-2" />
                          <p className="text-[13px] font-medium text-[var(--cm-ink)] m-0">
                            {companies.length === 0
                              ? "No leads in pipeline"
                              : "No leads match this filter"}
                          </p>
                          <p className="text-[12px] text-[var(--cm-ink-3)] mt-1 m-0">
                            {companies.length === 0
                              ? "Add a target company to start crafting outreach."
                              : "Switch back to All to inspect every company."}
                          </p>
                          {companies.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => setIsAdding(true)}
                              className="cm-btn cm-btn-primary mt-3 h-8"
                            >
                              <Plus size={13} />
                              <span>Add company</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setStatusFilter("all")}
                              className="cm-btn mt-3 h-8"
                            >
                              Show all
                            </button>
                          )}
                        </div>
                      ) : (
                        filteredCompanies.map((company: Company) => {
                          const stepIdx = getCurrentStepIndex(company.status);
                          const isSelected = String(selectedCompany?.id) === String(company.id);

                          return (
                            <div
                              key={company.id}
                              role="button"
                              tabIndex={0}
                              data-selected={isSelected}
                              onClick={() => {
                                setSelected(String(company.id));
                                if (isMobile) setMobileDetailsOpen(true);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  setSelected(String(company.id));
                                  if (isMobile) setMobileDetailsOpen(true);
                                }
                              }}
                              className="cm-row"
                            >
                              <div className="flex items-start gap-2.5 w-full">
                                <div className="w-8 h-8 rounded-[6px] border border-[var(--cm-border)] bg-[var(--cm-subtle)] flex items-center justify-center font-mono text-[11px] font-semibold text-[var(--cm-ink-2)] shrink-0">
                                  {company.company_name.slice(0, 2).toUpperCase()}
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="text-[13px] font-semibold text-[var(--cm-ink)] truncate m-0">
                                      {company.company_name}
                                    </p>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <StatusBadge status={company.status} />
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setDeleteTarget(company);
                                        }}
                                        title="Delete lead"
                                        aria-label="Delete lead"
                                        className="w-6 h-6 rounded-[6px] flex items-center justify-center text-[var(--cm-ink-4)] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    </div>
                                  </div>

                                  <p className="text-[12px] text-[var(--cm-ink-2)] truncate mt-0.5 m-0">
                                    {company.role}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center justify-between pl-[42px]">
                                <div className="flex items-center gap-1">
                                  {pipelineOrder.map((_, si) => (
                                    <div
                                      key={si}
                                      className={`h-1 w-3 rounded-[2px] transition-colors ${
                                        si <= stepIdx
                                          ? "bg-[var(--cm-accent)]"
                                          : "bg-zinc-200"
                                      }`}
                                    />
                                  ))}
                                </div>
                                <span className="text-[10.5px] text-[var(--cm-ink-4)] capitalize">
                                  {company.status.replace("_", " ")}
                                </span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* Right Inspector: Selected Company Outreach Studio */}
                  {(!isMobile || showMobileDetails) && (
                    <div className="cm-detail-pane">
                      {selectedCompany ? (
                        <m.div
                          key={selectedCompany.id}
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.16, ease: ease.out }}
                          className="flex flex-col min-h-full"
                        >
                          {isMobile && (
                            <div className="lg:hidden px-4 py-2.5 border-b border-[var(--cm-border)] bg-[var(--cm-subtle)]">
                              <button
                                type="button"
                                onClick={() => setMobileDetailsOpen(false)}
                                className="cm-btn h-7 px-2.5 text-[12px]"
                              >
                                <ChevronLeft size={13} />
                                <span>All leads</span>
                              </button>
                            </div>
                          )}

                          {/* Company Detail Header */}
                          <div className="p-4 sm:p-6 pb-4 sm:pb-5">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2.5 flex-wrap">
                                  <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--cm-ink)] m-0">
                                    {selectedCompany.company_name}
                                  </h2>
                                  <StatusBadge status={selectedCompany.status} />
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-[var(--cm-ink-3)]">
                                  <span>{selectedCompany.role}</span>
                                  {(selectedCompany.createdAt || selectedCompany.created_at) && (
                                    <>
                                      <span>·</span>
                                      <span>
                                        Added{" "}
                                        {new Date(
                                          selectedCompany.createdAt || selectedCompany.created_at!
                                        ).toLocaleDateString()}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>

                              {selectedCompany.website_url && (
                                <a
                                  href={selectedCompany.website_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="cm-btn h-8 px-2.5 text-[12px]"
                                >
                                  <span>Website</span>
                                  <ExternalLink size={12} />
                                </a>
                              )}
                            </div>

                            {/* Contextual Primary Action Bar */}
                            <div className="flex flex-wrap items-center gap-2 mt-4">
                              {selectedCompany.status === "mail_generated" ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={approveSingleMutation.isPending}
                                    onClick={() => approveSingleMutation.mutate(selectedCompany.id)}
                                    className="cm-btn cm-btn-primary"
                                  >
                                    <Check size={13} />
                                    <span>Approve email</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(selectedCompany)}
                                    className="cm-btn"
                                  >
                                    <Edit size={13} />
                                    <span>Edit draft</span>
                                  </button>
                                </>
                              ) : ["approved", "mail_sent", "replied"].includes(
                                  selectedCompany.status
                                ) ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const mailBody = cleanDraft(
                                        selectedCompany.generated_mail || "",
                                        selectedCompany
                                      );
                                      if (isMobile) {
                                        window.location.href = `mailto:${encodeURIComponent(
                                          selectedCompany.hr_email
                                        )}?subject=${encodeURIComponent(
                                          selectedCompany.generated_subject || ""
                                        )}&body=${encodeURIComponent(mailBody)}`;
                                      } else {
                                        window.open(
                                          `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
                                            selectedCompany.hr_email
                                          )}&su=${encodeURIComponent(
                                            selectedCompany.generated_subject || ""
                                          )}&body=${encodeURIComponent(mailBody)}`,
                                          "_blank"
                                        );
                                      }
                                      updateMutation.mutate({
                                        id: selectedCompany.id,
                                        data: { status: "mail_sent" },
                                      });
                                    }}
                                    className="cm-btn"
                                  >
                                    <GmailIcon />
                                    <span>Draft in Gmail</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(selectedCompany)}
                                    className="cm-btn"
                                  >
                                    <Edit size={13} />
                                    <span>Edit draft</span>
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={loadingId === selectedCompany.id}
                                    onClick={() => {
                                      setLoadingId(selectedCompany.id);
                                      setGenerationStep("Generating email with Gemini…");
                                      api.coldmail
                                        .generate(selectedCompany.id, "gemini", "gemini-2.5-flash")
                                        .then((draft) => {
                                          queryClient.invalidateQueries({
                                            queryKey: ["coldmail"],
                                          });
                                          if (!draft?.subject || !draft?.body) {
                                            toast.error(
                                              "AI service returned no draft. Please retry."
                                            );
                                            return;
                                          }
                                          toast.success("AI email draft generated");
                                        })
                                        .catch((e) => {
                                          toast.error(String(e));
                                          queryClient.invalidateQueries({
                                            queryKey: ["coldmail"],
                                          });
                                        })
                                        .finally(() => {
                                          setLoadingId(null);
                                          setGenerationStep("");
                                        });
                                    }}
                                    className="cm-btn cm-btn-primary"
                                  >
                                    {loadingId === selectedCompany.id ? (
                                      <>
                                        <RefreshCw size={13} className="animate-spin" />
                                        <span>{generationStep || "Generating…"}</span>
                                      </>
                                    ) : (
                                      <>
                                        <Send size={13} />
                                        <span>Generate AI email</span>
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      api.coldmail
                                        .skip(selectedCompany.id)
                                        .then(() =>
                                          queryClient.invalidateQueries({
                                            queryKey: ["coldmail"],
                                          })
                                        );
                                    }}
                                    className="cm-btn"
                                  >
                                    <SkipForward size={13} />
                                    <span>Skip</span>
                                  </button>
                                </>
                              )}

                              <button
                                type="button"
                                onClick={() => setDeleteTarget(selectedCompany)}
                                className="cm-btn cm-btn-danger-hover"
                                title="Delete lead"
                                aria-label="Delete lead"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>

                          {/* Unified Hairline Metadata Grid */}
                          <div className="cm-meta-grid">
                            <div className="cm-meta-cell">
                              <p className="text-[11px] font-medium text-[var(--cm-ink-3)] m-0">
                                Target contact
                              </p>
                              <p className="text-[12.5px] font-medium text-[var(--cm-ink)] truncate mt-0.5 m-0">
                                {selectedCompany.target_person_name || "Hiring Team"}
                              </p>
                              <p className="text-[11px] text-[var(--cm-ink-4)] truncate m-0">
                                {selectedCompany.target_person_role || "Recruiter"}
                              </p>
                            </div>

                            <div className="cm-meta-cell">
                              <p className="text-[11px] font-medium text-[var(--cm-ink-3)] m-0">
                                Recipient email
                              </p>
                              <p
                                className="text-[12.5px] font-medium text-[var(--cm-ink)] truncate mt-0.5 m-0"
                                title={selectedCompany.hr_email}
                              >
                                {selectedCompany.hr_email}
                              </p>
                              <p className="text-[11px] text-[var(--cm-ink-4)] m-0">
                                Direct outreach
                              </p>
                            </div>

                            <div className="cm-meta-cell">
                              <p className="text-[11px] font-medium text-[var(--cm-ink-3)] m-0">
                                Sender
                              </p>
                              <p className="text-[12.5px] font-medium text-[var(--cm-ink)] truncate mt-0.5 m-0">
                                {selectedCompany.sender_name || settings?.full_name || "Applicant"}
                              </p>
                              <p className="text-[11px] text-[var(--cm-ink-4)] truncate m-0">
                                {selectedCompany.sender_location || "Location not set"}
                              </p>
                            </div>

                            <div className="cm-meta-cell">
                              <p className="text-[11px] font-medium text-[var(--cm-ink-3)] m-0">
                                Key skills
                              </p>
                              <p
                                className="text-[12.5px] font-medium text-[var(--cm-ink)] truncate mt-0.5 m-0"
                                title={selectedCompany.key_skills || ""}
                              >
                                {selectedCompany.key_skills || "General"}
                              </p>
                              <p className="text-[11px] text-[var(--cm-ink-4)] truncate m-0">
                                {selectedCompany.experience_level || "Standard level"}
                              </p>
                            </div>
                          </div>

                          {/* Personalization Hook */}
                          <div className="pt-5">
                            <div className="cm-hook">
                              <p className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[var(--cm-accent)] m-0">
                                Personalization hook
                              </p>
                              <p className="text-[12.5px] text-[var(--cm-ink-2)] leading-[1.6] mt-1 m-0 [overflow-wrap:anywhere]">
                                {selectedCompany.personalization_hook ||
                                  "Waiting for generation to extract company context."}
                              </p>
                            </div>
                          </div>

                          {selectedCompany.error_message && (
                            <div className="mx-4 sm:mx-6 mt-4 px-3.5 py-2.5 border-l-2 border-red-500 bg-red-50/60 rounded-r-[6px]">
                              <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-red-700 m-0">
                                Generation error
                              </p>
                              <p className="text-[12px] text-red-900 mt-0.5 m-0 [overflow-wrap:anywhere]">
                                {selectedCompany.error_message}
                              </p>
                            </div>
                          )}

                          {/* Outreach Draft Section */}
                          <div className="p-4 sm:p-6 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <h3 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--cm-ink-3)] m-0">
                                  AI outreach draft
                                </h3>
                                {parsedVariants.length > 1 && (
                                  <span className="text-[11px] text-[var(--cm-ink-3)] tabular-nums">
                                    · {parsedVariants.length} versions
                                  </span>
                                )}
                              </div>

                              <label className="text-[12px] font-medium text-[var(--cm-ink-2)] inline-flex items-center gap-1.5 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={showFollowUps}
                                  onChange={(e) => setShowFollowUps(e.target.checked)}
                                  className="h-3.5 w-3.5 rounded border-zinc-300 accent-[#0f766e] cursor-pointer"
                                />
                                <span>Follow-up sequence</span>
                              </label>
                            </div>

                            {/* Variant Chooser */}
                            {parsedVariants.length > 1 && (
                              <div className="space-y-2 pb-1">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cm-border)]">
                                  <div className="flex items-center gap-1 overflow-x-auto">
                                    {parsedVariants.map((v) => {
                                      const active = selectedVariantId === v.id;
                                      const isActiveInDb = Boolean(
                                        selectedCompany.generated_mail &&
                                          v.body &&
                                          cleanDraft(
                                            selectedCompany.generated_mail,
                                            selectedCompany
                                          ).trim() ===
                                            cleanDraft(v.body, selectedCompany).trim()
                                      );

                                      return (
                                        <button
                                          key={v.id}
                                          type="button"
                                          onClick={() => setSelectedVariantId(v.id)}
                                          className={`relative h-8 px-2.5 text-[12px] font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition-colors ${
                                            active
                                              ? "text-[var(--cm-ink)] font-semibold"
                                              : "text-[var(--cm-ink-3)] hover:text-[var(--cm-ink)]"
                                          }`}
                                        >
                                          <span>{v.variant_name}</span>
                                          {isActiveInDb && (
                                            <span className="text-[10px] font-medium text-[var(--cm-accent)]">
                                              · Active
                                            </span>
                                          )}
                                          {active && (
                                            <m.div
                                              layoutId="cm-variant-tab"
                                              className="absolute left-2 right-2 bottom-0 h-[2px] bg-[var(--cm-accent)] rounded-t-[2px]"
                                              transition={{ duration: 0.16, ease: ease.out }}
                                            />
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>

                                  {!isCurrentActiveEmail && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        updateMutation.mutate({
                                          id: selectedCompany.id,
                                          data: {
                                            generated_subject: activeVariant.subject,
                                            generated_mail: activeVariant.body,
                                          },
                                        });
                                        toast.success(
                                          `Applied "${activeVariant.variant_name}" as active email`
                                        );
                                      }}
                                      disabled={updateMutation.isPending}
                                      className="cm-btn cm-btn-primary h-7 px-2.5 text-[11.5px] mb-1"
                                    >
                                      <Check size={12} />
                                      <span>Use this version</span>
                                    </button>
                                  )}
                                </div>

                                {activeVariant.angle && (
                                  <p className="text-[11.5px] text-[var(--cm-ink-3)] m-0">
                                    <span className="font-medium text-[var(--cm-ink-2)]">
                                      Angle:{" "}
                                    </span>
                                    {activeVariant.angle}
                                  </p>
                                )}
                              </div>
                            )}

                            {/* Email Subject & Body Canvas */}
                            <div className="cm-email-canvas">
                              <div className="px-4 py-2.5 border-b border-[var(--cm-border)] bg-[var(--cm-subtle)] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[10.5px] font-medium uppercase tracking-[0.04em] text-[var(--cm-ink-4)]">
                                      Subject
                                    </span>
                                    {parsedVariants.length > 1 && (
                                      <span
                                        className={`text-[10.5px] font-medium ${
                                          isCurrentActiveEmail
                                            ? "text-[var(--cm-accent)]"
                                            : "text-amber-700"
                                        }`}
                                      >
                                        {isCurrentActiveEmail
                                          ? "· Active for send & draft"
                                          : "· Previewing alternative"}
                                      </span>
                                    )}
                                  </div>
                                  <p
                                    className="text-[13px] font-medium text-[var(--cm-ink)] truncate mt-0.5 m-0"
                                    title={displayedSubject}
                                  >
                                    {displayedSubject || "No subject generated yet."}
                                  </p>
                                </div>

                                {displayedSubject && (
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(displayedSubject);
                                        toast.success("Subject copied");
                                      }}
                                      className="cm-btn h-7 px-2.5 text-[11.5px]"
                                    >
                                      <Copy size={11} />
                                      <span>Copy subject</span>
                                    </button>
                                    {displayedBody && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          navigator.clipboard.writeText(
                                            cleanDraft(displayedBody, selectedCompany)
                                          );
                                          toast.success("Email body copied");
                                        }}
                                        className="cm-btn h-7 px-2.5 text-[11.5px]"
                                      >
                                        <Copy size={11} />
                                        <span>Copy body</span>
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>

                              <div className="p-4">
                                {displayedBody ? (
                                  <div className="font-sans text-[13px] leading-[1.72] text-[var(--cm-ink-2)] whitespace-pre-wrap break-words [overflow-wrap:anywhere] select-text">
                                    {cleanDraft(displayedBody, selectedCompany)}
                                  </div>
                                ) : (
                                  <div className="py-5 flex flex-col items-center justify-center text-center">
                                    <ColdMailEmptyIllustration variant="idle" />
                                    <p className="text-[12.5px] font-medium text-[var(--cm-ink)] mt-1 m-0">
                                      {loadingId === selectedCompany.id
                                        ? "Researching company and drafting outreach…"
                                        : "No outreach draft yet"}
                                    </p>
                                    <p className="text-[12px] text-[var(--cm-ink-3)] mt-1 max-w-sm m-0">
                                      Click Generate AI email above to research {selectedCompany.company_name} and draft tailored outreach.
                                    </p>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Follow-up Sequence */}
                            {showFollowUps && variantsData?.followups && (
                              <div className="space-y-3 pt-2 border-t border-[var(--cm-border)]">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--cm-ink-3)] m-0">
                                  Follow-up sequence
                                </p>

                                {[
                                  {
                                    key: "day4",
                                    label: "Follow-up 1 (Day 4)",
                                    fallbackSubject: "Follow-up 4",
                                    data: variantsData.followups.day4,
                                  },
                                  {
                                    key: "day7",
                                    label: "Follow-up 2 (Day 7)",
                                    fallbackSubject: "Follow-up 7",
                                    data: variantsData.followups.day7,
                                  },
                                ].map((item) => {
                                  if (!item.data) return null;
                                  const subj =
                                    item.data.subject_options?.[0] || item.fallbackSubject;
                                  return (
                                    <div key={item.key} className="cm-email-canvas">
                                      <div className="px-4 py-2 border-b border-[var(--cm-border)] bg-[var(--cm-subtle)] flex items-center justify-between gap-2">
                                        <div className="min-w-0">
                                          <span className="text-[12px] font-semibold text-[var(--cm-ink)]">
                                            {item.label}
                                          </span>
                                          <span className="text-[11.5px] text-[var(--cm-ink-3)] ml-2">
                                            Re: {subj}
                                          </span>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            navigator.clipboard.writeText(
                                              `Subject: ${subj}\n\n${item.data.body}`
                                            );
                                            toast.success("Copied to clipboard");
                                          }}
                                          className="cm-btn h-7 px-2.5 text-[11.5px] shrink-0"
                                        >
                                          <Copy size={11} />
                                          <span>Copy</span>
                                        </button>
                                      </div>
                                      <div className="p-4">
                                        <p className="text-[12.5px] text-[var(--cm-ink-2)] font-sans whitespace-pre-wrap leading-[1.68] break-words [overflow-wrap:anywhere] m-0">
                                          {cleanDraft(item.data.body, selectedCompany)}
                                        </p>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </m.div>
                      ) : (
                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                          <ColdMailEmptyIllustration variant="idle" />
                          <p className="text-[13.5px] font-semibold text-[var(--cm-ink)] mt-2 m-0">
                            Select a company
                          </p>
                          <p className="text-[12px] text-[var(--cm-ink-3)] mt-1 max-w-xs leading-relaxed m-0">
                            Choose a target lead from the pipeline to generate, review, and send personalized outreach.
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </m.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </m.div>

      <AiErrorModal open={showAiErrorModal} onClose={() => setShowAiErrorModal(false)} />
    </>
  );
}
