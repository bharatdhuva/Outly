import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { m, AnimatePresence } from "motion/react";
import { dur, ease } from "@/lib/motion-tokens";
import { useToast } from "@/hooks/use-toast";
import { api, EvaluationResult } from "@/lib/api";
import { useQuery } from "@tanstack/react-query";
import { saveCachedFile, loadCachedFile, clearCachedFile } from "@/lib/fileCache";
import StudioPdfCanvas from "@/components/StudioPdfCanvas";
import StudioEmptyIllustration from "@/components/StudioEmptyIllustration";
import AiErrorModal from "@/components/AiErrorModal";
import { AnimatedNumber } from "@/components/motion/AnimatedNumber";
import {
  Loader2,
  Upload,
  AlertTriangle,
  RefreshCw,
  Check,
  AlertCircle,
  X,
  FileText,
  Lock,
  Sparkles,
  ZoomIn,
  ZoomOut,
  Maximize2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import "./AtsScore.css";

const SCAN_STAGES = [
  { label: "Extracting layout & ATS text layer", detail: "Verifying headings, margins, and parsable text" },
  { label: "Evaluating section structure & bullet impact", detail: "Checking action verbs and quantified outcomes" },
  { label: "Mapping technical skills & role signals", detail: "Identifying core competencies and potential gaps" },
  { label: "Running Gemini qualitative review", detail: "Generating concrete wording & clarity improvements" },
];

function getMissingKeywordsArray(kw: any): string[] {
  if (!kw) return [];
  if (Array.isArray(kw)) {
    return kw.filter((k) => typeof k === "string" && k.trim());
  }
  if (typeof kw === "object") {
    return [
      ...(Array.isArray(kw.hard_skills) ? kw.hard_skills : []),
      ...(Array.isArray(kw.tools_technologies) ? kw.tools_technologies : []),
      ...(Array.isArray(kw.soft_skills) ? kw.soft_skills : []),
    ].filter((k) => typeof k === "string" && k.trim());
  }
  return [];
}

function getKeyRecommendations(res: EvaluationResult): string[] {
  const list: string[] = [];

  if (res.suggestions && Array.isArray(res.suggestions)) {
    res.suggestions.forEach((s) => {
      if (s && typeof s === "string" && s.trim()) {
        const trimmed = s.trim();
        if (!list.includes(trimmed)) list.push(trimmed);
      }
    });
  }

  if (res.formatting_issues && Array.isArray(res.formatting_issues)) {
    res.formatting_issues.forEach((f) => {
      if (f && typeof f === "string" && f.trim()) {
        const trimmed = f.trim();
        if (!list.includes(trimmed)) list.push(trimmed);
      }
    });
  }

  if (
    res.experience_analysis &&
    res.experience_analysis.seniority_match !== "Good" &&
    res.experience_analysis.comments
  ) {
    const seniorityNote = `Experience Alignment: ${res.experience_analysis.comments}`;
    if (!list.includes(seniorityNote)) list.push(seniorityNote);
  }

  const missing = getMissingKeywordsArray(res.missing_keywords);
  if (missing.length > 0) {
    const topMissing = missing.slice(0, 5).join(", ");
    const keywordNote = `Add role-specific keywords: ${topMissing}${
      missing.length > 5 ? ` (+${missing.length - 5} more)` : ""
    }`;
    if (!list.some((item) => item.toLowerCase().includes("keywords"))) {
      list.push(keywordNote);
    }
  }

  return list;
}

function getGeminiSuggestions(res: EvaluationResult) {
  const analysis = res.llm_analysis;
  if (!analysis) return [];

  return [
    ...(analysis.weaknesses || []).map((text) => ({ section: "Improve", text, rationale: "" })),
    ...(analysis.rewrite_suggestions || []).map((item) => ({
      section: item.section,
      text: item.suggested,
      rationale: item.rationale,
    })),
  ].filter((item) => item.text.trim());
}

/** Parse plain resume text cleanly into sections when no binary PDF is stored. */
function parseStructuredSections(text: string) {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length)
    return { heading: "", subheading: "", sections: [] as { title: string; body: string }[] };

  const headers = [
    "SUMMARY",
    "OBJECTIVE",
    "SKILLS",
    "TECHNICAL SKILLS",
    "EXPERIENCE",
    "WORK EXPERIENCE",
    "PROFESSIONAL EXPERIENCE",
    "PROJECTS",
    "EDUCATION",
    "CERTIFICATIONS",
    "ACHIEVEMENTS",
  ];

  const firstIdx = lines.findIndex((line) => {
    const upper = line.toUpperCase().replace(/[^A-Z ]/g, "").trim();
    return headers.includes(upper);
  });

  if (firstIdx === -1) {
    return {
      heading: lines[0] || "Resume",
      subheading: lines.length > 1 ? lines[1] : "",
      sections: lines.length > 2 ? [{ title: "CONTENT", body: lines.slice(2).join("\n") }] : [],
    };
  }

  const heading = firstIdx > 0 ? lines[0] : "Candidate";
  const subheading = firstIdx > 1 ? lines.slice(1, firstIdx).join(" · ") : "";
  const sections: { title: string; body: string }[] = [];
  let activeTitle = "";
  let buf: string[] = [];

  for (let i = firstIdx; i < lines.length; i++) {
    const line = lines[i];
    const upper = line.toUpperCase().replace(/[^A-Z ]/g, "").trim();
    if (headers.includes(upper)) {
      if (activeTitle && buf.length) sections.push({ title: activeTitle, body: buf.join("\n") });
      activeTitle = upper;
      buf = [];
    } else {
      buf.push(line);
    }
  }
  if (activeTitle && buf.length) sections.push({ title: activeTitle, body: buf.join("\n") });

  return { heading, subheading, sections };
}

export default function AtsScorePage() {
  const { toast } = useToast();
  const navigate = useNavigate();

  const { data: userData } = useQuery({
    queryKey: ["currentUser"],
    queryFn: api.auth.me,
    enabled: !!localStorage.getItem("outly_token"),
  });

  const userEmail = userData?.user?.email || "anonymous";
  const fileCacheKey = `ats_file_${userEmail}`;
  const isPro =
    userData?.user?.plan === "pro" || localStorage.getItem("outly_premium_user") === "true";

  const { data: limitData, refetch: refetchLimitStatus } = useQuery({
    queryKey: ["atsLimitStatus", userEmail],
    queryFn: api.ats.getLimitStatus,
    enabled: !!localStorage.getItem("outly_token"),
    staleTime: 0,
  });

  const [resume, setResume] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeFileName, setResumeFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [parsingFile, setParsingFile] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [result, setResult] = useState<EvaluationResult | null>(null);
  const [selectedVaultId, setSelectedVaultId] = useState<string>("custom");
  const [isDragging, setIsDragging] = useState(false);
  const [isLimitExceeded, setIsLimitExceeded] = useState(false);
  const [scanCount, setScanCount] = useState<number>(0);

  const [unlockAtTime, setUnlockAtTime] = useState<string | null>(null);
  const [countdownText, setCountdownText] = useState("");
  const [showAiErrorModal, setShowAiErrorModal] = useState(false);

  const [reportTab, setReportTab] = useState<"overview" | "suggestions" | "keywords">("overview");
  const [pdfPage, setPdfPage] = useState(0);
  const [pdfCount, setPdfCount] = useState(1);
  const [zoom, setZoom] = useState<number | "fit">(1);

  // Live animated stage index during scanning
  const [scanStageIdx, setScanStageIdx] = useState(0);

  const resultContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scanInProgressRef = useRef(false);

  const [isStateLoaded, setIsStateLoaded] = useState(false);
  const [prevUserEmail, setPrevUserEmail] = useState("anonymous");

  if (userEmail !== prevUserEmail) {
    setPrevUserEmail(userEmail);
    setIsStateLoaded(false);
  }

  useEffect(() => {
    let active = true;
    const loadedResume = localStorage.getItem(`ats_resume_${userEmail}`) || "";
    const loadedFileName = localStorage.getItem(`ats_resume_file_name_${userEmail}`) || "";
    const savedResult = localStorage.getItem(`ats_result_${userEmail}`);
    let loadedResult = null;
    try {
      loadedResult = savedResult ? JSON.parse(savedResult) : null;
    } catch {
      loadedResult = null;
    }
    if (
      loadedResult &&
      !["python_gemini", "python_only", "validation"].includes(loadedResult.analysis_source)
    ) {
      localStorage.removeItem(`ats_result_${userEmail}`);
      loadedResult = null;
    }

    const loadedVaultId = localStorage.getItem(`ats_selected_vault_id_${userEmail}`) || "custom";

    setResume(loadedResume);
    setResumeFileName(loadedFileName);
    setResult(loadedResult);
    setSelectedVaultId(loadedVaultId);
    setIsStateLoaded(true);

    // Restore original File binary from IndexedDB so PDF preview stays intact across refreshes/switches
    void loadCachedFile(fileCacheKey).then((cached) => {
      if (!active) return;
      if (cached && loadedVaultId === "custom" && loadedResume) {
        setResumeFile(cached);
      } else {
        setResumeFile(null);
      }
    });

    return () => {
      active = false;
    };
  }, [userEmail, fileCacheKey]);

  useEffect(() => {
    if (!isStateLoaded) return;
    localStorage.setItem(`ats_resume_${userEmail}`, resume);
  }, [resume, userEmail, isStateLoaded]);

  useEffect(() => {
    if (!isStateLoaded) return;
    localStorage.setItem(`ats_resume_file_name_${userEmail}`, resumeFileName);
  }, [resumeFileName, userEmail, isStateLoaded]);

  useEffect(() => {
    if (!isStateLoaded) return;
    if (result) {
      localStorage.setItem(`ats_result_${userEmail}`, JSON.stringify(result));
    } else {
      localStorage.removeItem(`ats_result_${userEmail}`);
    }
  }, [result, userEmail, isStateLoaded]);

  useEffect(() => {
    if (!isStateLoaded) return;
    localStorage.setItem(`ats_selected_vault_id_${userEmail}`, selectedVaultId);
  }, [selectedVaultId, userEmail, isStateLoaded]);

  const [scanStatus, setScanStatus] = useState("");
  const [showScanLoader, setShowScanLoader] = useState(false);

  // Cycle live scan stage smoothly while showScanLoader is true
  useEffect(() => {
    if (!showScanLoader) {
      setScanStageIdx(0);
      return;
    }
    setScanStageIdx(0);
    const id = window.setInterval(() => {
      setScanStageIdx((prev) => Math.min(SCAN_STAGES.length - 1, prev + 1));
    }, 2400);
    return () => window.clearInterval(id);
  }, [showScanLoader]);

  const { data: resumes = [] } = useQuery({
    queryKey: ["resume", "list"],
    queryFn: api.resume.list,
  });

  const handleVaultSelect = (idStr: string) => {
    setSelectedVaultId(idStr);
    setResumeFile(null);
    void clearCachedFile(fileCacheKey);
    setResumeFileName("");
    setResume("");
    setResult(null);
    setPdfPage(0);
    setZoom(1);
    if (idStr !== "custom") {
      const found = resumes.find((r) => String(r.id) === idStr);
      if (found) {
        setResume(found.content || "");
        setResumeFileName(found.filename || found.label || "Saved resume");
      }
    }
  };

  const getCountdown = (unlockIso: string): string => {
    const diff = new Date(unlockIso).getTime() - Date.now();
    if (diff <= 0) return "";
    const hrs = Math.floor(diff / (1000 * 60 * 60));
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const secs = Math.floor((diff % (1000 * 60)) / 1000);
    const pad = (num: number) => String(num).padStart(2, "0");
    if (hrs > 0) return `${hrs}h ${pad(mins)}m ${pad(secs)}s`;
    return `${mins}m ${pad(secs)}s`;
  };

  useEffect(() => {
    const userPrefix = userData?.user?.email || "anonymous";
    if (isPro) {
      setIsLimitExceeded(false);
      setUnlockAtTime(null);
      setCountdownText("");
      return;
    }

    const savedCount = parseInt(localStorage.getItem(`ats_scan_count_${userPrefix}`) || "0", 10);
    setScanCount(savedCount);

    const stored = localStorage.getItem(`ats_limit_unlock_${userPrefix}`);
    if (stored) {
      const unlockTime = new Date(stored).getTime();
      if (Date.now() >= unlockTime) {
        localStorage.removeItem(`ats_limit_unlock_${userPrefix}`);
        localStorage.removeItem(`ats_scan_count_${userPrefix}`);
        setScanCount(0);
        setIsLimitExceeded(false);
        setUnlockAtTime(null);
        setCountdownText("");
      } else {
        setIsLimitExceeded(true);
        setUnlockAtTime(stored);
        setCountdownText(getCountdown(stored));
      }
    } else if (savedCount >= 3) {
      const unlockIso = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
      localStorage.setItem(`ats_limit_unlock_${userPrefix}`, unlockIso);
      setIsLimitExceeded(true);
      setUnlockAtTime(unlockIso);
      setCountdownText(getCountdown(unlockIso));
    } else if (limitData?.isLimitExceeded) {
      setIsLimitExceeded(true);
      if (limitData.unlockAt) {
        setUnlockAtTime(limitData.unlockAt);
        setCountdownText(getCountdown(limitData.unlockAt));
        localStorage.setItem(`ats_limit_unlock_${userPrefix}`, limitData.unlockAt);
      }
    } else {
      setIsLimitExceeded(false);
    }
  }, [isPro, limitData, userEmail, userData]);

  useEffect(() => {
    if (!unlockAtTime) return;
    setCountdownText(getCountdown(unlockAtTime));

    const timer = setInterval(() => {
      const diff = new Date(unlockAtTime).getTime() - Date.now();
      if (diff <= 0) {
        setIsLimitExceeded(false);
        setUnlockAtTime(null);
        setCountdownText("");
        const userPrefix = userData?.user?.email || "anonymous";
        localStorage.removeItem(`ats_limit_unlock_${userPrefix}`);
        clearInterval(timer);
      } else {
        setCountdownText(getCountdown(unlockAtTime));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [unlockAtTime, userData]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => setIsDragging(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processResumeFile(file);
  };

  const processResumeFile = async (file: File) => {
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "txt" && ext !== "pdf" && ext !== "docx") {
      toast({
        variant: "destructive",
        title: "Unsupported File",
        description: "Please upload a .txt, .pdf, or .docx file.",
      });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast({
        variant: "destructive",
        title: "File Too Large",
        description: "Maximum file size allowed is 5 MB.",
      });
      return;
    }

    setResumeFile(file);
    void saveCachedFile(fileCacheKey, file);
    setResumeFileName(file.name);
    setResume("");
    setResult(null);
    setPdfPage(0);
    setZoom(1);
    setParsingFile(true);
    setUploadProgress(0);

    const progressInterval = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev >= 95) {
          clearInterval(progressInterval);
          return 95;
        }
        return prev + Math.floor(Math.random() * 12) + 6;
      });
    }, 150);

    try {
      const data = await api.ats.parseFile(file);
      setResume(data.content);
      setSelectedVaultId("custom");
    } catch (err: any) {
      const errStr = String(err?.message || err);
      const isLimit =
        err?.data?.code === "LIMIT_ATS_EXCEEDED" ||
        (err?.status === 403 &&
          !errStr.includes("<html") &&
          !errStr.includes("<!DOCTYPE") &&
          (err?.data?.code?.startsWith("LIMIT_") ||
            errStr.includes("LIMIT_ATS_EXCEEDED") ||
            errStr.toLowerCase().includes("limit reached")));

      if (isLimit) {
        setIsLimitExceeded(true);
        const unlockIso = err?.data?.unlockAt || null;
        if (unlockIso) {
          setUnlockAtTime(unlockIso);
          setCountdownText(getCountdown(unlockIso));
          const userPrefix = userData?.user?.email || "anonymous";
          localStorage.setItem(`ats_limit_unlock_${userPrefix}`, unlockIso);
        }
        window.dispatchEvent(
          new CustomEvent("outly_limit_exceeded", {
            detail: {
              code: "LIMIT_ATS_EXCEEDED",
              message:
                err?.data?.message && !String(err?.data?.message).includes("<html")
                  ? err.data.message
                  : "Free tier is limited to 3 ATS checks per 12 hours. Upgrade to Outly Pro for unlimited scans.",
            },
          })
        );
        setResumeFile(null);
        void clearCachedFile(fileCacheKey);
        setResumeFileName("");
        return;
      }

      try {
        const fileExt = (file.name.split(".").pop() || "").toLowerCase();
        if (fileExt === "txt" || fileExt === "md") {
          const text = await file.text();
          if (text && text.trim().length > 20) {
            setResume(text);
            setSelectedVaultId("custom");
            return;
          }
        }
        toast({
          variant: "destructive",
          title: "File Parsing Failed",
          description: "Unable to extract text from this document. Upload a clear PDF, DOCX, or TXT.",
        });
        setResumeFile(null);
        void clearCachedFile(fileCacheKey);
        setResumeFileName("");
        setResume("");
        setResult(null);
      } catch {
        toast({
          variant: "destructive",
          title: "Error Reading File",
          description: "Could not read this file format. Upload .txt, .pdf, or .docx.",
        });
        setResumeFile(null);
        void clearCachedFile(fileCacheKey);
        setResumeFileName("");
        setResume("");
        setResult(null);
      }
    } finally {
      clearInterval(progressInterval);
      setUploadProgress(100);
      setTimeout(() => {
        setParsingFile(false);
        setUploadProgress(0);
      }, 300);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processResumeFile(file);
    e.target.value = "";
  };

  const triggerAtsScan = async (resumeText: string) => {
    if (isLimitExceeded || scanCount >= 3) {
      window.dispatchEvent(
        new CustomEvent("outly_limit_exceeded", {
          detail: {
            code: "LIMIT_ATS_EXCEEDED",
            message:
              "Free tier is limited to 3 ATS checks per 12 hours. Upgrade to Outly Pro for unlimited scans.",
          },
        })
      );
      return;
    }
    if (!resumeText.trim() || scanInProgressRef.current) return;
    scanInProgressRef.current = true;
    setShowScanLoader(true);
    setScanStatus("Analyzing resume structure, skills, and ATS readability…");
    setResult(null);
    setLoading(true);
    try {
      const data = await api.ats.score(resumeText, "");
      setResult(data);
      setReportTab("overview");

      if (!isPro) {
        const userPrefix = userData?.user?.email || "anonymous";
        const currentCount = parseInt(localStorage.getItem(`ats_scan_count_${userPrefix}`) || "0", 10);
        const newCount = currentCount + 1;
        localStorage.setItem(`ats_scan_count_${userPrefix}`, String(newCount));
        setScanCount(newCount);

        if (newCount >= 3) {
          const unlockIso = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
          localStorage.setItem(`ats_limit_unlock_${userPrefix}`, unlockIso);
          setIsLimitExceeded(true);
          setUnlockAtTime(unlockIso);
          setCountdownText(getCountdown(unlockIso));
          setTimeout(() => {
            window.dispatchEvent(
              new CustomEvent("outly_limit_exceeded", {
                detail: {
                  code: "LIMIT_ATS_EXCEEDED",
                  message:
                    "You have completed your 3 free ATS scans. Upgrade to Outly Pro for unlimited scans.",
                  unlockAt: unlockIso,
                },
              })
            );
          }, 600);
        }
      }

      refetchLimitStatus();
      window.dispatchEvent(
        new CustomEvent("outly-notification", {
          detail: {
            title: "ATS check complete",
            description: `ATS Match Score: ${data.score}/100.`,
          },
        })
      );
      if (data.isValidResume === false) {
        toast({
          variant: "destructive",
          title: "Invalid Resume Format",
          description: "Upload a resume with standard sections (Experience, Skills, Education).",
        });
      } else {
        toast({
          title: "ATS check complete",
          description: `Your resume score is ${data.score}/100.`,
        });
      }
    } catch (err: any) {
      const errStr = String(err?.message || err);
      const isLimitError =
        err?.data?.code === "LIMIT_ATS_EXCEEDED" ||
        (err?.status === 403 &&
          !errStr.includes("<html") &&
          !errStr.includes("<!DOCTYPE") &&
          (err?.data?.code?.startsWith("LIMIT_") ||
            errStr.includes("LIMIT_ATS_EXCEEDED") ||
            errStr.toLowerCase().includes("limit reached")));

      if (isLimitError) {
        setIsLimitExceeded(true);
        const unlockIso = err?.data?.unlockAt || null;
        if (unlockIso) {
          setUnlockAtTime(unlockIso);
          setCountdownText(getCountdown(unlockIso));
          const userPrefix = userData?.user?.email || "anonymous";
          localStorage.setItem(`ats_limit_unlock_${userPrefix}`, unlockIso);
        }
        window.dispatchEvent(
          new CustomEvent("outly_limit_exceeded", {
            detail: {
              code: "LIMIT_ATS_EXCEEDED",
              message:
                err?.data?.message && !String(err?.data?.message).includes("<html")
                  ? err.data.message
                  : "Free tier is limited to 3 ATS checks per 12 hours. Upgrade to Outly Pro.",
            },
          })
        );
      } else {
        const isAiError =
          err?.status === 429 ||
          errStr.includes("Gemini") ||
          errStr.includes("GoogleGenerativeAI") ||
          errStr.includes("evaluations failed") ||
          errStr.toLowerCase().includes("rate limit") ||
          errStr.toLowerCase().includes("too many requests") ||
          errStr.includes("404");
        if (isAiError) {
          setShowAiErrorModal(true);
        } else {
          toast({
            variant: "destructive",
            title: "Evaluation Failed",
            description: errStr.length > 200 ? "Request failed. Please try again." : errStr,
          });
        }
      }
      setResult(null);
      refetchLimitStatus();
    } finally {
      scanInProgressRef.current = false;
      setShowScanLoader(false);
      setLoading(false);
    }
  };

  const handleCheckScoreClick = () => {
    if (!resume.trim() || parsingFile || loading || showScanLoader) return;
    triggerAtsScan(resume);
  };

  const contentScore = result?.breakdown?.skills_match ?? 0;
  const formatScore = result?.breakdown?.formatting_readability ?? 0;
  const styleScore = result?.breakdown?.impact_metrics ?? 0;
  const keyRecommendations = result ? getKeyRecommendations(result) : [];
  const geminiSuggestions = result ? getGeminiSuggestions(result) : [];
  const matchedKeywords = result?.matched_keywords ?? [];
  const missingKeywords = getMissingKeywordsArray(result?.missing_keywords);

  const FACTORS = [
    {
      id: "contact",
      label: "Contact details",
      category: "Content",
      passed: result ? resume.includes("@") || /\d{10}/.test(resume) : null,
    },
    {
      id: "headings",
      label: "Section headings",
      category: "Structure",
      passed: result ? (result.breakdown?.experience_match ?? 0) >= 50 : null,
    },
    {
      id: "density",
      label: "Keyword coverage",
      category: "Content",
      passed: result ? contentScore >= 50 : null,
    },
    {
      id: "verbs",
      label: "Action & impact",
      category: "Language",
      passed: result ? styleScore >= 50 : null,
    },
    {
      id: "impact",
      label: "Quantified impact",
      category: "Content",
      passed: result ? styleScore >= 50 : null,
    },
    {
      id: "parsability",
      label: "File parsability",
      category: "Format",
      passed: result ? result.isValidResume !== false : null,
    },
    {
      id: "spacing",
      label: "Length & readability",
      category: "Format",
      passed: result ? formatScore >= 50 : null,
    },
  ];

  const hasLoadedResume = Boolean(result || resume.trim());
  const selectedVaultItem = resumes.find((r) => String(r.id) === selectedVaultId);
  const hasPdfBinary = Boolean(
    (resumeFile &&
      (resumeFile.type.toLowerCase().includes("pdf") ||
        resumeFile.name.toLowerCase().endsWith(".pdf"))) ||
      (!resumeFile && selectedVaultItem?.filename?.toLowerCase().endsWith(".pdf"))
  );
  const vaultPdfUrl =
    !resumeFile && selectedVaultItem?.filename?.toLowerCase().endsWith(".pdf")
      ? api.resume.getFileUrl(selectedVaultId)
      : null;
  const structuredText = parseStructuredSections(resume);

  const openFilePicker = () => {
    if (isLimitExceeded || scanCount >= 3) {
      window.dispatchEvent(
        new CustomEvent("outly_limit_exceeded", {
          detail: {
            code: "LIMIT_ATS_EXCEEDED",
            message:
              "Free tier is limited to 3 ATS checks per 12 hours. Upgrade to Outly Pro for unlimited scans.",
          },
        })
      );
      return;
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
    fileInputRef.current?.click();
  };

  return (
    <m.div
      className="outly-ats"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: dur.enter / 1000, ease: ease.out }}
    >
      <div className="ats-shell">
        {/* Unified Top Header */}
        <header className="ats-topbar">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--ats-ink)] m-0">
              ATS Score
            </h1>
            {hasLoadedResume && (
              <>
                <span className="text-[var(--ats-border-strong)] select-none">/</span>
                <span className="text-[12.5px] text-[var(--ats-ink-3)] truncate">
                  {resumeFile ? resumeFile.name : resumeFileName || "Uploaded Resume"}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasLoadedResume && !(isLimitExceeded || scanCount >= 3) && !parsingFile && !showScanLoader && (
              <>
                <button type="button" onClick={openFilePicker} className="ats-btn">
                  <RefreshCw size={12} />
                  <span className="hidden sm:inline">Change file</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setResult(null);
                    setResume("");
                    setResumeFile(null);
                    void clearCachedFile(fileCacheKey);
                    setResumeFileName("");
                    setSelectedVaultId("custom");
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="ats-btn ats-btn-ghost w-7 px-0"
                  title="Clear resume"
                  aria-label="Clear resume"
                >
                  <X size={14} />
                </button>
              </>
            )}

            {hasLoadedResume && !result && !parsingFile && !showScanLoader && (
              <button
                type="button"
                onClick={handleCheckScoreClick}
                disabled={loading || !resume.trim()}
                className="ats-btn ats-btn-primary"
              >
                Check ATS score
              </button>
            )}

            {result && !showScanLoader && (
              <button
                type="button"
                onClick={() => navigate("/resume-tailor")}
                className="ats-btn"
              >
                <Sparkles size={12} className="text-[var(--ats-accent)]" />
                <span>Tailor for a role</span>
              </button>
            )}

            {!hasLoadedResume && !(isLimitExceeded || scanCount >= 3) && !parsingFile && (
              <button type="button" onClick={openFilePicker} className="ats-btn ats-btn-primary">
                <Upload size={13} />
                <span>Upload resume</span>
              </button>
            )}
          </div>
        </header>

        {/* Document-First Two-Panel Split */}
        <div className="ats-split">
          {/* LEFT: Document Preview / Upload / Animated Scan */}
          <section className="ats-doc-pane" aria-label="Resume Document">
            {hasLoadedResume && !(isLimitExceeded || scanCount >= 3) && (
              <div className="ats-pane-bar">
                <span className="text-[12px] font-medium text-[var(--ats-ink-2)] flex items-center gap-1.5">
                  <FileText size={13} className="text-[var(--ats-ink-3)]" />
                  <span>{showScanLoader ? "Scanning document…" : "Document Preview"}</span>
                </span>

                {hasPdfBinary && !showScanLoader && (
                  <div className="flex items-center gap-1.5">
                    <div className="inline-flex items-center rounded-[6px] border border-[var(--ats-border)] bg-[var(--ats-bg)] h-6 overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          setZoom((z) => (z === "fit" ? 0.9 : Math.max(0.5, +(z - 0.1).toFixed(2))))
                        }
                        className="h-full px-1.5 text-[var(--ats-ink-3)] hover:text-[var(--ats-ink)] hover:bg-[var(--ats-surface)] cursor-pointer border-0 bg-transparent"
                        aria-label="Zoom out"
                      >
                        <ZoomOut size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setZoom(1)}
                        className="h-full px-2 text-[11px] tabular-nums font-medium text-[var(--ats-ink-2)] hover:bg-[var(--ats-surface)] cursor-pointer border-0 bg-transparent"
                        title="Reset to 100%"
                      >
                        {zoom === "fit" ? "Fit" : `${Math.round(zoom * 100)}%`}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setZoom((z) => (z === "fit" ? 1.0 : Math.min(1.8, +(z + 0.1).toFixed(2))))
                        }
                        className="h-full px-1.5 text-[var(--ats-ink-3)] hover:text-[var(--ats-ink)] hover:bg-[var(--ats-surface)] cursor-pointer border-0 bg-transparent"
                        aria-label="Zoom in"
                      >
                        <ZoomIn size={11} />
                      </button>
                      <span className="w-px h-3 bg-[var(--ats-border)]" />
                      <button
                        type="button"
                        onClick={() => setZoom((z) => (z === "fit" ? 1 : "fit"))}
                        className="h-full px-1.5 text-[var(--ats-ink-3)] hover:text-[var(--ats-ink)] hover:bg-[var(--ats-surface)] cursor-pointer border-0 bg-transparent"
                        aria-label="Fit entire page"
                        title="Fit whole page"
                      >
                        <Maximize2 size={10} />
                      </button>
                    </div>

                    {pdfCount > 1 && (
                      <div className="inline-flex items-center gap-0.5 text-[11px] tabular-nums text-[var(--ats-ink-3)]">
                        <button
                          type="button"
                          disabled={!pdfPage}
                          onClick={() => setPdfPage((p) => p - 1)}
                          className="p-1 rounded hover:bg-[var(--ats-surface)] disabled:opacity-35 cursor-pointer border-0 bg-transparent"
                          aria-label="Previous page"
                        >
                          <ChevronLeft size={12} />
                        </button>
                        <span className="font-medium text-[var(--ats-ink-2)]">
                          {pdfPage + 1}/{pdfCount}
                        </span>
                        <button
                          type="button"
                          disabled={pdfPage >= pdfCount - 1}
                          onClick={() => setPdfPage((p) => p + 1)}
                          className="p-1 rounded hover:bg-[var(--ats-surface)] disabled:opacity-35 cursor-pointer border-0 bg-transparent"
                          aria-label="Next page"
                        >
                          <ChevronRight size={12} />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="ats-doc-desk">
              <AnimatePresence mode="wait">
                {isLimitExceeded || scanCount >= 3 ? (
                  <m.div
                    key="limit"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="m-auto max-w-sm text-center p-6 space-y-3 select-none"
                  >
                    <div className="w-9 h-9 rounded-[6px] border border-amber-200 bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
                      <Lock size={16} />
                    </div>
                    <div>
                      <h2 className="text-[14px] font-semibold text-[var(--ats-ink)] m-0">
                        Free limit reached{countdownText ? ` · Unlocks in ${countdownText}` : ""}
                      </h2>
                      <p className="text-[12px] text-[var(--ats-ink-3)] mt-1 m-0 leading-relaxed">
                        You have completed 3 ATS scans. Upgrade to Outly Pro for unlimited checks.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        window.dispatchEvent(
                          new CustomEvent("outly_limit_exceeded", {
                            detail: {
                              code: "LIMIT_ATS_EXCEEDED",
                              message:
                                "Free tier is limited to 3 ATS checks per 12 hours. Upgrade to Outly Pro for unlimited scans.",
                            },
                          })
                        )
                      }
                      className="ats-btn ats-btn-primary"
                    >
                      Upgrade to Pro
                    </button>
                  </m.div>
                ) : parsingFile ? (
                  <m.div
                    key="parsing"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="m-auto max-w-xs w-full text-center space-y-3 p-6"
                  >
                    <Loader2 size={18} className="animate-spin text-[var(--ats-accent)] mx-auto" />
                    <div>
                      <p className="text-[13px] font-medium text-[var(--ats-ink)] m-0">
                        Parsing resume…
                      </p>
                      <p className="text-[11.5px] text-[var(--ats-ink-3)] mt-0.5 m-0 tabular-nums">
                        {uploadProgress}% complete
                      </p>
                    </div>
                    <div className="h-1.5 rounded-full bg-zinc-200 overflow-hidden">
                      <div
                        className="h-full bg-[var(--ats-accent)] transition-all duration-200"
                        style={{ width: `${Math.max(8, uploadProgress)}%` }}
                      />
                    </div>
                  </m.div>
                ) : showScanLoader ? (
                  <m.div
                    key="scanning-sheet"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="m-auto flex flex-col items-center justify-center text-center p-6"
                  >
                    <StudioEmptyIllustration variant="scan" />
                    <p className="text-[13px] font-medium text-[var(--ats-ink)] mt-1 m-0">
                      Scanning resume…
                    </p>
                    <p className="text-[11.5px] text-[var(--ats-ink-3)] mt-0.5 m-0">
                      Extracting layout, section headings, and keyword signals
                    </p>
                  </m.div>
                ) : hasLoadedResume ? (
                  <m.div
                    key={hasPdfBinary ? `pdf-${resumeFile?.name || selectedVaultId}` : "text-sheet"}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2, ease: ease.out }}
                    className="w-full flex justify-center"
                  >
                    {result?.isValidResume === false ? (
                      <div className="ats-paper-sheet max-w-[540px] p-10 text-center my-auto space-y-2">
                        <AlertCircle size={20} className="text-amber-600 mx-auto" />
                        <p className="text-[13.5px] font-semibold text-[var(--ats-ink)] m-0">
                          Document not recognized as a resume
                        </p>
                        <p className="text-[12px] text-[var(--ats-ink-3)] m-0 leading-relaxed">
                          {result.error ||
                            "Upload a resume containing standard sections (Experience, Skills, Education)."}
                        </p>
                      </div>
                    ) : hasPdfBinary ? (
                      <StudioPdfCanvas
                        file={resumeFile}
                        url={vaultPdfUrl}
                        pageIndex={pdfPage}
                        zoom={zoom}
                        sheetClassName="ats-paper-sheet"
                        onCount={setPdfCount}
                      />
                    ) : (
                      <div className="ats-paper-sheet max-w-[600px] p-7 sm:p-9 text-left">
                        <div className="border-b border-zinc-200 pb-3.5 mb-4">
                          <h2 className="text-[16px] font-semibold text-zinc-950 m-0">
                            {structuredText.heading}
                          </h2>
                          {structuredText.subheading && (
                            <p className="text-[11.5px] text-zinc-500 mt-1 m-0">
                              {structuredText.subheading}
                            </p>
                          )}
                        </div>
                        <div className="space-y-4">
                          {structuredText.sections.map((sec, idx) => (
                            <div key={idx} className="space-y-1">
                              <h3 className="text-[10.5px] font-semibold text-zinc-500 tracking-[0.1em] uppercase border-b border-zinc-100 pb-1 m-0">
                                {sec.title}
                              </h3>
                              <p className="text-[12px] text-zinc-800 leading-[1.6] whitespace-pre-line m-0">
                                {sec.body}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </m.div>
                ) : (
                  <m.div
                    key="empty-upload"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18, ease: ease.out }}
                    className="m-auto w-full max-w-md"
                  >
                    <div className="rounded-[8px] border border-[var(--ats-border)] bg-[var(--ats-bg)] overflow-hidden">
                      <div
                        onClick={openFilePicker}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        className={`p-8 sm:p-9 text-center transition-colors cursor-pointer ${
                          isDragging
                            ? "bg-[var(--ats-accent-tint)]"
                            : "hover:bg-[var(--ats-surface)]"
                        }`}
                      >
                        <div className="w-10 h-10 rounded-[6px] border border-[var(--ats-border)] bg-[var(--ats-surface)] text-[var(--ats-ink-2)] flex items-center justify-center mx-auto mb-3.5">
                          <Upload size={17} />
                        </div>
                        <h2 className="text-[14px] font-semibold text-[var(--ats-ink)] m-0">
                          Upload a resume to check ATS fit
                        </h2>
                        <p className="text-[12px] text-[var(--ats-ink-3)] mt-1 mb-0 leading-relaxed">
                          Drop a PDF, DOCX, or TXT file here, or{" "}
                          <span className="text-[var(--ats-accent)] font-medium underline underline-offset-4">
                            browse files
                          </span>
                        </p>
                        <p className="text-[11px] text-[var(--ats-ink-4)] mt-2.5 m-0">Max 5 MB</p>
                      </div>

                      {resumes.length > 0 && (
                        <div className="border-t border-[var(--ats-border)] bg-[var(--ats-surface)] px-4 py-2.5 flex items-center justify-between gap-3">
                          <span className="text-[12px] font-medium text-[var(--ats-ink-3)] flex items-center gap-1.5 shrink-0">
                            <FileText size={13} className="text-[var(--ats-ink-4)]" />
                            <span>From Vault</span>
                          </span>
                          <select
                            aria-label="Load saved resume from Vault"
                            className="h-8 flex-1 max-w-[240px] rounded-[6px] border border-[var(--ats-border)] bg-[var(--ats-bg)] px-2.5 text-[12px] text-[var(--ats-ink)] cursor-pointer focus:outline-none focus:border-[var(--ats-accent)]"
                            value={selectedVaultId}
                            onChange={(e) => handleVaultSelect(e.target.value)}
                          >
                            <option value="custom">Select saved resume…</option>
                            {resumes.map((r) => (
                              <option key={r.id} value={String(r.id)}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </m.div>
                )}
              </AnimatePresence>
            </div>
          </section>

          {/* RIGHT: ATS Report Inspector */}
          <aside ref={resultContainerRef} className="ats-inspector-pane" aria-label="ATS Compatibility">
            <div className="ats-tabs-bar" role="tablist">
              {(
                [
                  ["overview", "Compatibility", result ? result.score : null],
                  [
                    "suggestions",
                    "Findings",
                    result ? geminiSuggestions.length + keyRecommendations.length : null,
                  ],
                  ["keywords", "Keywords", result ? matchedKeywords.length : null],
                ] as ["overview" | "suggestions" | "keywords", string, number | null][]
              ).map(([key, label, badge]) => {
                const active = reportTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setReportTab(key)}
                    className={`ats-tab-btn ${active ? "is-active" : ""}`}
                  >
                    <span>{label}</span>
                    {badge !== null && (
                      <span
                        className={`text-[11px] tabular-nums ${
                          key === "overview"
                            ? "text-[var(--ats-accent)] font-semibold"
                            : "text-[var(--ats-ink-4)] font-normal"
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                    {active && (
                      <m.span
                        layoutId="ats-active-tab-underline"
                        className="ats-tab-underline"
                        transition={{ type: "spring", stiffness: 450, damping: 35 }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="ats-inspector-scroll">
              <AnimatePresence mode="wait">
                {showScanLoader ? (
                  <m.div
                    key="live-scan-stages"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18, ease: ease.out }}
                    className="p-6 sm:p-7 space-y-5"
                  >
                    <div>
                      <span className="text-[11px] uppercase tracking-[0.06em] font-semibold text-[var(--ats-accent)] block">
                        Analysis in progress
                      </span>
                      <h3 className="text-[14.5px] font-semibold text-[var(--ats-ink)] mt-1 m-0">
                        {scanStatus || "Inspecting resume…"}
                      </h3>
                    </div>

                    <ul className="divide-y divide-[var(--ats-border)] border-y border-[var(--ats-border)] list-none m-0 p-0">
                      {SCAN_STAGES.map((stage, idx) => {
                        const done = idx < scanStageIdx;
                        const active = idx === scanStageIdx;
                        return (
                          <li key={stage.label} className="py-3 flex items-start gap-3">
                            <span className="mt-0.5 shrink-0">
                              {done ? (
                                <span className="w-4 h-4 rounded-full bg-[#0f766e]/10 text-[var(--ats-accent)] flex items-center justify-center">
                                  <Check size={11} />
                                </span>
                              ) : active ? (
                                <Loader2 size={15} className="animate-spin text-[var(--ats-accent)]" />
                              ) : (
                                <span className="w-4 h-4 rounded-full border border-zinc-300 block" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p
                                className={`text-[12.5px] font-medium m-0 ${
                                  done || active ? "text-[var(--ats-ink)]" : "text-[var(--ats-ink-4)]"
                                }`}
                              >
                                {stage.label}
                              </p>
                              <p className="text-[11.5px] text-[var(--ats-ink-3)] mt-0.5 m-0">
                                {stage.detail}
                              </p>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </m.div>
                ) : !result ? (
                  <m.div
                    key={`pre-scan-${reportTab}-${hasLoadedResume ? "loaded" : "empty"}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={{ duration: 0.16, ease: ease.out }}
                    className="h-full flex flex-col items-center justify-center p-8 text-center"
                  >
                    {reportTab === "suggestions" ? (
                      <div className="max-w-xs space-y-3">
                        <StudioEmptyIllustration variant="findings" />
                        <h3 className="text-[14px] font-semibold text-[var(--ats-ink)] m-0">
                          {hasLoadedResume ? "Findings ready after scan" : "No improvement findings yet"}
                        </h3>
                        <p className="text-[12.5px] text-[var(--ats-ink-3)] leading-relaxed m-0">
                          {hasLoadedResume
                            ? "Run a scan to get prioritized Gemini rewrites and deterministic ATS parser findings."
                            : "Upload or select a resume on the left to inspect Gemini suggestions and formatting checks."}
                        </p>
                        {hasLoadedResume && (
                          <button
                            type="button"
                            onClick={handleCheckScoreClick}
                            disabled={parsingFile || loading || showScanLoader || !resume.trim()}
                            className="ats-btn ats-btn-primary h-8 px-4"
                          >
                            Check ATS score
                          </button>
                        )}
                      </div>
                    ) : reportTab === "keywords" ? (
                      <div className="max-w-xs space-y-3">
                        <StudioEmptyIllustration variant="keywords" />
                        <h3 className="text-[14px] font-semibold text-[var(--ats-ink)] m-0">
                          {hasLoadedResume ? "Keywords ready after scan" : "No keyword signals yet"}
                        </h3>
                        <p className="text-[12.5px] text-[var(--ats-ink-3)] leading-relaxed m-0">
                          {hasLoadedResume
                            ? "Scan this resume to extract detected technical skills, role signals, and potential gaps."
                            : "Add a resume on the left to inspect detected competencies and keyword coverage."}
                        </p>
                        {hasLoadedResume && (
                          <button
                            type="button"
                            onClick={handleCheckScoreClick}
                            disabled={parsingFile || loading || showScanLoader || !resume.trim()}
                            className="ats-btn ats-btn-primary h-8 px-4"
                          >
                            Check ATS score
                          </button>
                        )}
                      </div>
                    ) : hasLoadedResume ? (
                      <div className="max-w-xs space-y-3">
                        <StudioEmptyIllustration variant="ready" />
                        <h3 className="text-[14px] font-semibold text-[var(--ats-ink)] m-0">
                          Ready to scan
                        </h3>
                        <p className="text-[12.5px] text-[var(--ats-ink-3)] leading-relaxed m-0">
                          Run an ATS compatibility check on{" "}
                          <strong className="font-medium text-[var(--ats-ink)]">
                            {resumeFile ? resumeFile.name : resumeFileName || "this resume"}
                          </strong>{" "}
                          to inspect section health, readability, and actionable edits.
                        </p>
                        <button
                          type="button"
                          onClick={handleCheckScoreClick}
                          disabled={parsingFile || loading || showScanLoader || !resume.trim()}
                          className="ats-btn ats-btn-primary h-8 px-4"
                        >
                          Check ATS score
                        </button>
                      </div>
                    ) : (
                      <div className="max-w-xs space-y-1.5">
                        <StudioEmptyIllustration variant="scan" />
                        <h3 className="text-[14px] font-semibold text-[var(--ats-ink)] m-0">
                          No scan yet
                        </h3>
                        <p className="text-[12.5px] text-[var(--ats-ink-3)] leading-relaxed m-0">
                          Add or select a resume on the left to inspect ATS score, structural checks, and keyword signals.
                        </p>
                      </div>
                    )}
                  </m.div>
                ) : reportTab === "overview" ? (
                  <m.div
                    key="tab-overview"
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={{ duration: 0.16, ease: ease.out }}
                    className="divide-y divide-[var(--ats-border)]"
                  >
                    {/* Overall Score */}
                    <div className="px-5 py-4 space-y-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <div>
                          <span className="text-[11px] uppercase tracking-[0.06em] font-medium text-[var(--ats-ink-3)] block">
                            Overall ATS Score
                          </span>
                          <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                            <span className="text-3xl font-semibold tracking-tight text-[var(--ats-ink)]">
                              <AnimatedNumber value={result.score} />
                            </span>
                            <span className="text-[13px] text-[var(--ats-ink-4)]">/ 100</span>
                          </div>
                        </div>

                        <span
                          className={`text-[12px] font-medium ${
                            result.isValidResume === false
                              ? "text-red-600"
                              : result.score >= 80
                              ? "text-[var(--ats-accent)]"
                              : result.score >= 50
                              ? "text-amber-700"
                              : "text-red-600"
                          }`}
                        >
                          {result.isValidResume === false
                            ? "Resume not recognized"
                            : result.score >= 80
                            ? "Strong foundation"
                            : result.score >= 50
                            ? "Room to improve"
                            : "Needs attention"}
                        </span>
                      </div>

                      <div className="h-1.5 rounded-full bg-zinc-100 overflow-hidden">
                        <m.div
                          className="h-full rounded-full bg-[var(--ats-accent)]"
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.max(0, Math.min(100, result.score))}%` }}
                          transition={{ duration: 0.65, ease: ease.out }}
                        />
                      </div>

                      {result.analysis_source && result.isValidResume !== false && (
                        <p className="text-[11.5px] text-[var(--ats-ink-3)] m-0">
                          {result.analysis_source === "python_gemini"
                            ? "Evaluated with deterministic Python parser checks + Gemini review."
                            : "Evaluated with deterministic Python parser checks."}
                          {result.analysis_notice ? ` ${result.analysis_notice}` : ""}
                        </p>
                      )}
                    </div>

                    {/* 4 Metric Breakdown */}
                    {result.breakdown && (
                      <div className="grid grid-cols-4 divide-x divide-[var(--ats-border)]">
                        {[
                          ["Skills", result.breakdown.skills_match],
                          ["Experience", result.breakdown.experience_match],
                          ["Format", result.breakdown.formatting_readability],
                          ["Impact", result.breakdown.impact_metrics],
                        ].map(([label, val]) => (
                          <div key={String(label)} className="px-3.5 py-3">
                            <span className="block text-[11px] text-[var(--ats-ink-3)]">{label}</span>
                            <span className="block mt-0.5 text-[15px] font-semibold tabular-nums text-[var(--ats-ink)]">
                              {val}
                              <span className="text-[11px] font-normal text-[var(--ats-ink-4)]">/100</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Compatibility Checks */}
                    <section className="px-5 py-4">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--ats-ink-2)] m-0">
                          Compatibility Checks
                        </h3>
                        <span className="text-[11px] tabular-nums text-[var(--ats-ink-4)]">
                          {FACTORS.filter((f) => f.passed).length} of {FACTORS.length} passed
                        </span>
                      </div>

                      <ul className="divide-y divide-zinc-100 list-none m-0 p-0">
                        {FACTORS.map((factor, idx) => {
                          const passed = Boolean(factor.passed);
                          return (
                            <m.li
                              key={factor.id}
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.16, delay: idx * 0.025, ease: ease.out }}
                              className="py-2 flex items-center justify-between gap-3 text-[12.5px]"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                                    passed
                                      ? "bg-[#0f766e]/10 text-[var(--ats-accent)]"
                                      : "bg-amber-50 text-amber-700"
                                  }`}
                                >
                                  {passed ? <Check size={11} /> : <AlertTriangle size={10} />}
                                </span>
                                <span className="text-[var(--ats-ink)] font-medium truncate">
                                  {factor.label}
                                </span>
                              </div>
                              <span className="text-[11px] text-[var(--ats-ink-4)] shrink-0">
                                {factor.category}
                              </span>
                            </m.li>
                          );
                        })}
                      </ul>
                    </section>
                  </m.div>
                ) : reportTab === "suggestions" ? (
                  <m.div
                    key="tab-suggestions"
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={{ duration: 0.16, ease: ease.out }}
                    className="divide-y divide-[var(--ats-border)]"
                  >
                    {result.llm_analysis && (
                      <section className="px-5 py-4 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--ats-accent)] m-0">
                            Gemini Review Suggestions
                          </h3>
                          <span className="text-[11px] tabular-nums text-[var(--ats-ink-4)]">
                            {geminiSuggestions.length}
                          </span>
                        </div>

                        {result.llm_analysis.strengths?.length ? (
                          <p className="text-[12px] text-[var(--ats-ink-2)] leading-relaxed m-0">
                            <strong className="font-medium text-[var(--ats-ink)]">Strengths:</strong>{" "}
                            {result.llm_analysis.strengths.join(" · ")}
                          </p>
                        ) : null}

                        {geminiSuggestions.length === 0 ? (
                          <p className="text-[12px] text-[var(--ats-ink-3)] m-0">
                            No high-priority rewrites flagged by Gemini.
                          </p>
                        ) : (
                          <ul className="divide-y divide-zinc-100 list-none m-0 p-0">
                            {geminiSuggestions.map((item, i) => (
                              <m.li
                                key={i}
                                initial={{ opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.16, delay: i * 0.03, ease: ease.out }}
                                className="py-2.5 flex gap-3 text-[12.5px] leading-relaxed"
                              >
                                <span className="text-[11px] font-mono text-[var(--ats-accent)] tabular-nums pt-0.5">
                                  {String(i + 1).padStart(2, "0")}
                                </span>
                                <div className="min-w-0">
                                  <span className="font-medium text-[var(--ats-ink)]">{item.section}: </span>
                                  <span className="text-[var(--ats-ink-2)]">{item.text}</span>
                                  {item.rationale && (
                                    <span className="block text-[11.5px] text-[var(--ats-ink-3)] mt-0.5">
                                      {item.rationale}
                                    </span>
                                  )}
                                </div>
                              </m.li>
                            ))}
                          </ul>
                        )}
                      </section>
                    )}

                    <section className="px-5 py-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--ats-ink-2)] m-0">
                          Parser & ATS Checks
                        </h3>
                        <span className="text-[11px] tabular-nums text-[var(--ats-ink-4)]">
                          {keyRecommendations.length}
                        </span>
                      </div>

                      {keyRecommendations.length === 0 ? (
                        <p className="text-[12px] text-[var(--ats-ink-3)] m-0">
                          No parser issues detected.
                        </p>
                      ) : (
                        <ul className="divide-y divide-zinc-100 list-none m-0 p-0">
                          {keyRecommendations.map((rec, i) => (
                            <m.li
                              key={i}
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.16, delay: i * 0.03, ease: ease.out }}
                              className="py-2.5 flex gap-3 text-[12.5px] leading-relaxed"
                            >
                              <span className="text-[11px] font-mono text-[var(--ats-ink-4)] tabular-nums pt-0.5">
                                {String(i + 1).padStart(2, "0")}
                              </span>
                              <span className="text-[var(--ats-ink-2)]">{rec}</span>
                            </m.li>
                          ))}
                        </ul>
                      )}
                    </section>
                  </m.div>
                ) : (
                  <m.div
                    key="tab-keywords"
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={{ duration: 0.16, ease: ease.out }}
                    className="divide-y divide-[var(--ats-border)]"
                  >
                    <section className="px-5 py-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--ats-accent)] m-0">
                          Detected in Resume
                        </h3>
                        <span className="text-[11px] tabular-nums text-[var(--ats-ink-4)]">
                          {matchedKeywords.length}
                        </span>
                      </div>

                      {matchedKeywords.length === 0 ? (
                        <p className="text-[12px] text-[var(--ats-ink-3)] m-0">
                          No keywords detected in this scan.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {matchedKeywords.map((kw) => (
                            <span
                              key={kw}
                              className="px-2 py-0.5 rounded-[5px] border border-[#0f766e]/25 bg-[#0f766e]/[0.06] text-[#0f766e] text-[11.5px] font-medium"
                            >
                              {kw}
                            </span>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="px-5 py-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-amber-800 m-0">
                          Potential Gaps
                        </h3>
                        <span className="text-[11px] tabular-nums text-[var(--ats-ink-4)]">
                          {missingKeywords.length}
                        </span>
                      </div>

                      {missingKeywords.length === 0 ? (
                        <p className="text-[12px] text-[var(--ats-ink-3)] m-0">
                          No keyword gaps flagged for a general ATS check. Tailor against a specific JD in Studio for role-level coverage.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {missingKeywords.map((kw) => (
                            <span
                              key={kw}
                              className="px-2 py-0.5 rounded-[5px] border border-amber-200 bg-amber-50/70 text-amber-900 text-[11.5px] font-medium"
                            >
                              {kw}
                            </span>
                          ))}
                        </div>
                      )}
                    </section>
                  </m.div>
                )}
              </AnimatePresence>
            </div>
          </aside>
        </div>
      </div>

      <AiErrorModal open={showAiErrorModal} onClose={() => setShowAiErrorModal(false)} />

      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        accept=".pdf,.docx,.txt"
        onChange={handleFileUpload}
      />
    </m.div>
  );
}
