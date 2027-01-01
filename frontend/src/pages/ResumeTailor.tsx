import { useRef, useState, useEffect } from "react";
import { lazy, Suspense } from "react";
import { fetchApi } from "@/lib/api";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { saveCachedFile, loadCachedFile, clearCachedFile } from "@/lib/fileCache";
import AiErrorModal from "@/components/AiErrorModal";
import { AnimatedNumber } from "@/components/motion/AnimatedNumber";
import { Spinner } from "@/components/Spinner";
import { m, AnimatePresence } from "motion/react";
import { dur, ease, spring } from "@/lib/motion-tokens";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import PdfViewer from "@/components/PdfViewer";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from "@/components/ui/dialog";
import { 
  Loader2, 
  Upload, 
  X, 
  FileText, 
  Copy, 
  Download, 
  Save, 
  Check, 
  CheckCircle,
  CheckCircle2,
  Lock, 
  RefreshCw, 
  Info, 
  ExternalLink, 
  Target,
  AlertCircle,
  Search,
  Layers,
  Zap,
  ArrowUpRight,
  ArrowRight,
  Trash2,
  ClipboardPaste
} from "lucide-react";
import { FileUploadCard, UploadedFile } from "@/components/ui/file-upload-card";
import "./ResumeTailor.css";

const parseJobInfo = (text: string) => {
  if (!text || text.trim().length === 0) {
    return { title: "Senior Software Engineer", company: "Target Company", location: "Bengaluru" };
  }
  const lines = text.trim().split("\n").map(l => l.trim()).filter(Boolean);
  
  let title = "";
  let company = "";
  let location = "";

  for (const line of lines.slice(0, 8)) {
    const clean = line.replace(/^[#*\-•\s]+/, "").trim();
    if (!clean) continue;
    
    const roleMatch = clean.match(/(?:role|position|job\s*title|looking\s+for\s+(?:an?|the)?)\s*[:\-–]?\s*([A-Za-z0-9\s/&,.-]+)/i);
    if (roleMatch && roleMatch[1].trim().length < 60) {
      title = roleMatch[1].trim();
      break;
    }

    const atMatch = clean.match(/^([A-Za-z0-9\s/&,.-]+?)\s+(?:at|@)\s+([A-Za-z0-9\s&,.-]+)$/i);
    if (atMatch && atMatch[1].length < 50) {
      title = atMatch[1].trim();
      company = atMatch[2].trim();
      break;
    }

    const dashMatch = clean.match(/^([A-Za-z0-9\s/&,.-]+?)\s*[-–|]\s*([A-Za-z0-9\s&,.-]+)$/);
    if (dashMatch && dashMatch[1].length < 50 && !dashMatch[1].toLowerCase().includes("http")) {
      title = dashMatch[1].trim();
      company = dashMatch[2].trim();
      break;
    }

    if (!title && clean.length > 3 && clean.length < 55 && !clean.includes(":") && !clean.includes("http")) {
      title = clean;
    }
  }

  for (const line of lines.slice(0, 15)) {
    if (!company) {
      const compMatch = line.match(/(?:company|organization|about\s+us)\s*[:\-–]?\s*([A-Za-z0-9\s&,.-]+)/i);
      if (compMatch && compMatch[1].trim().length < 40) {
        company = compMatch[1].trim();
      }
    }
    if (!location) {
      const locMatch = line.match(/(?:location|place|city|based\s+in)\s*[:\-–]?\s*([A-Za-z0-9\s,.-]+)/i);
      if (locMatch && locMatch[1].trim().length < 40) {
        location = locMatch[1].trim();
      }
    }
  }

  if (!title) title = "Senior Software Engineer";
  if (!company) company = "Google";
  if (!location) location = "Bengaluru";

  return { title, company, location };
};

const getTailoredAgo = (iso?: string) => {
  if (!iso) return "tailored 2 minutes ago";
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return "tailored just now";
  if (diffMins === 1) return "tailored 1 minute ago";
  if (diffMins < 60) return `tailored ${diffMins} minutes ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours === 1) return "tailored 1 hour ago";
  return `tailored ${diffHours} hours ago`;
};

const validateResumeTextClient = (text: string): { isValid: boolean; error?: string } => {
  if (!text || text.trim().length < 150) {
    return {
      isValid: false,
      error: "The uploaded document is too short to be a valid resume."
    };
  }

  const lowerText = text.toLowerCase();

  // 1. Resume sections detection
  const hasExperience = /experience|work\s+history|employment|professional\s+experience|professional\s+history|job\s+history/i.test(lowerText);
  const hasEducation = /education|academic|university|college|degree|qualification/i.test(lowerText);
  const hasSkills = /skills|technical\s+skills|expertise|technologies|core\s+competencies|competencies|programming\s+languages/i.test(lowerText);
  const hasProjects = /projects|personal\s+projects|academic\s+projects|key\s+projects/i.test(lowerText);
  const hasSummary = /summary|professional\s+summary|objective|career\s+objective|profile|about\s+me/i.test(lowerText);
  const hasCertifications = /certifications|certificates|awards|interests/i.test(lowerText);

  // 2. Contact info indicators
  const hasEmail = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/i.test(lowerText);
  const hasPhone = /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/.test(lowerText);
  const hasLinks = /linkedin\.com|github\.com/i.test(lowerText);
  
  const hasContactInfo = hasEmail || hasPhone || hasLinks || /email|phone|contact/i.test(lowerText);

  // 3. Count matching major sections
  let sectionMatchCount = 0;
  if (hasExperience) sectionMatchCount++;
  if (hasEducation) sectionMatchCount++;
  if (hasSkills) sectionMatchCount++;
  if (hasProjects) sectionMatchCount++;
  if (hasSummary) sectionMatchCount++;
  if (hasCertifications) sectionMatchCount++;

  // 4. Non-resume markers
  const isInvoiceOrReceipt = /invoice|bill\s+to|amount\s+due|payment\s+due|total\s+due|receipt|subtotal|tax\s+invoice|transaction\s+id/i.test(lowerText) && sectionMatchCount < 2;
  const isTaxForm = /form\s+\d{4}|tax\s+return|internal\s+revenue|irs|w-2|form\s+w2|1040/i.test(lowerText) && sectionMatchCount < 2;
  const isRecipe = /ingredients|instructions|cook\s+time|prep\s+time|servings|recipe/i.test(lowerText) && !hasExperience && !hasEducation;
  const isGenericCode = /import\s+.*\s+from|const\s+.*=|function\s+.*\(|class\s+.*\s*\{/i.test(lowerText) && !hasExperience && !hasEducation && !hasSkills;

  const meetsSectionRequirement = sectionMatchCount >= 2;
  
  if (!meetsSectionRequirement || !hasContactInfo || isInvoiceOrReceipt || isTaxForm || isRecipe || isGenericCode) {
    return {
      isValid: false,
      error: "The uploaded file does not appear to be a resume/CV. Please upload a valid resume containing standard sections (e.g., Experience, Education, Skills, or Projects) and contact information."
    };
  }

  return { isValid: true };
};

const PdfReview = lazy(() => import("./PdfReview"));
export default function ResumeTailorPage() {
  const [params] = useSearchParams();
  const id = params.get("review");
  if (id) return <Suspense fallback={<p>Loading review…</p>}><PdfReview key={id} id={id}/></Suspense>;
  return <TailorEditor/>;
}

function TailorEditor() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  
  // Persistent states stored in sessionStorage
  const [isValidResume, setIsValidResume] = useState<boolean | null>(() => {
    try {
      const val = sessionStorage.getItem("rt_isValidResume");
      return val ? JSON.parse(val) : null;
    } catch {
      return null;
    }
  });
  const [resumeValidationError, setResumeValidationError] = useState<string | null>(() => sessionStorage.getItem("rt_resumeValidationError"));
  const [jobDesc, setJobDesc] = useState(() => sessionStorage.getItem("rt_jobDesc") || "");
  const [jobTitle, setJobTitle] = useState(() => sessionStorage.getItem("rt_jobTitle") || "");
  const [companyName, setCompanyName] = useState(() => sessionStorage.getItem("rt_companyName") || "");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeText, setResumeText] = useState<string | null>(() => sessionStorage.getItem("rt_resumeText"));
  const [selectedVaultId, setSelectedVaultId] = useState<string>(() => sessionStorage.getItem("rt_selectedVaultId") || "custom");

  // Restore uploaded PDF/DOCX binary across browser refresh or route switching
  useEffect(() => {
    let active = true;
    if (selectedVaultId === "custom" && resumeText) {
      void loadCachedFile("rt_resumeFile").then((cached) => {
        if (active && cached) setResumeFile(cached);
      });
    }
    return () => {
      active = false;
    };
  }, []);
  const [loading, setLoading] = useState(false);

  const uploadedFiles: UploadedFile[] = resumeFile
    ? [
        {
          id: "tailor-resume-upload",
          file: resumeFile,
          progress: loading ? 0 : 100,
          status: loading ? "uploading" : "completed",
        },
      ]
    : [];
  const [tailoredResult, setTailoredResult] = useState<string | null>(() => sessionStorage.getItem("rt_tailoredResult"));
  const [tailoring, setTailoring] = useState(false);
  const [tailoringDots, setTailoringDots] = useState("...");
  const [copied, setCopied] = useState(false);
  const [savingToVault, setSavingToVault] = useState(false);
  const [matchedKeywords, setMatchedKeywords] = useState<string[]>(() => {
    try {
      const val = sessionStorage.getItem("rt_matchedKeywords");
      return val ? JSON.parse(val) : [];
    } catch {
      return [];
    }
  });
  const [missingKeywords, setMissingKeywords] = useState<string[] | {
    hard_skills: string[];
    soft_skills: string[];
    tools_technologies: string[];
  }>(() => {
    try {
      const val = sessionStorage.getItem("rt_missingKeywords");
      return val ? JSON.parse(val) : { hard_skills: [], soft_skills: [], tools_technologies: [] };
    } catch {
      return { hard_skills: [], soft_skills: [], tools_technologies: [] };
    }
  });
  const [sources, setSources] = useState<Array<{ title: string; url: string; domain: string }>>(() => {
    try {
      const val = sessionStorage.getItem("rt_sources");
      return val ? JSON.parse(val) : [];
    } catch {
      return [];
    }
  });
  const [modificationsSummary, setModificationsSummary] = useState<string[]>(() => {
    try {
      const val = sessionStorage.getItem("rt_modificationsSummary");
      return val ? JSON.parse(val) : [];
    } catch {
      return [];
    }
  });
  const [isEditing, setIsEditing] = useState(false);
  const [tailoredAt, setTailoredAt] = useState<string>(() => sessionStorage.getItem("rt_tailoredAt") || "");

  useEffect(() => {
    if (tailoredAt) {
      sessionStorage.setItem("rt_tailoredAt", tailoredAt);
    } else {
      sessionStorage.removeItem("rt_tailoredAt");
    }
  }, [tailoredAt]);

  const [isLimitExceeded, setIsLimitExceeded] = useState(false);
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [unlockAtTime, setUnlockAtTime] = useState<string | null>(null);
  const [countdownText, setCountdownText] = useState("");
  const [showAiErrorModal, setShowAiErrorModal] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const jdTextareaRef = useRef<HTMLTextAreaElement>(null);

  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  const [mobileStep, setMobileStep] = useState(1);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Sync states to sessionStorage on changes
  useEffect(() => {
    sessionStorage.setItem("rt_jobDesc", jobDesc);
  }, [jobDesc]);

  useEffect(() => {
    if (resumeText !== null) {
      sessionStorage.setItem("rt_resumeText", resumeText);
    } else {
      sessionStorage.removeItem("rt_resumeText");
    }
  }, [resumeText]);

  useEffect(() => {
    sessionStorage.setItem("rt_selectedVaultId", selectedVaultId);
  }, [selectedVaultId]);

  useEffect(() => {
    if (tailoredResult !== null) {
      sessionStorage.setItem("rt_tailoredResult", tailoredResult);
    } else {
      sessionStorage.removeItem("rt_tailoredResult");
    }
  }, [tailoredResult]);

  useEffect(() => {
    sessionStorage.setItem("rt_matchedKeywords", JSON.stringify(matchedKeywords));
  }, [matchedKeywords]);

  useEffect(() => {
    sessionStorage.setItem("rt_missingKeywords", JSON.stringify(missingKeywords));
  }, [missingKeywords]);

  useEffect(() => {
    sessionStorage.setItem("rt_sources", JSON.stringify(sources));
  }, [sources]);

  useEffect(() => {
    sessionStorage.setItem("rt_modificationsSummary", JSON.stringify(modificationsSummary));
  }, [modificationsSummary]);

  useEffect(() => {
    if (isValidResume !== null) {
      sessionStorage.setItem("rt_isValidResume", JSON.stringify(isValidResume));
    } else {
      sessionStorage.removeItem("rt_isValidResume");
    }
  }, [isValidResume]);

  useEffect(() => {
    if (resumeValidationError !== null) {
      sessionStorage.setItem("rt_resumeValidationError", resumeValidationError);
    } else {
      sessionStorage.removeItem("rt_resumeValidationError");
    }
  }, [resumeValidationError]);

  // Animating tailoring dots loader
  useEffect(() => {
    let interval: number;
    if (tailoring) {
      let count = 0;
      interval = window.setInterval(() => {
        count = (count + 1) % 4;
        setTailoringDots(".".repeat(count));
      }, 500);
    }
    return () => clearInterval(interval);
  }, [tailoring]);

  // Fetch resumes from vault
  const { data: resumes = [] } = useQuery({
    queryKey: ["resume", "list"],
    queryFn: api.resume.list,
  });

  // Fetch current user session to get user specific details
  const { data: userData } = useQuery({
    queryKey: ["currentUser"],
    queryFn: api.auth.me,
    enabled: !!localStorage.getItem("outly_token"),
  });

  const [savingPdf,setSavingPdf] = useState(false);
  const [pdfError,setPdfError] = useState("");
  const history = useQuery({
    queryKey:["pdf-reviews",userData?.user.id],
    queryFn:()=>fetchApi<{_id:string;name:string;createdAt:string;status:string}[]>("/ats/reviews"),
    enabled:!!userData?.user.id && !userData.user.isDemo,
    retry:false,
  });
  const {data:formats} = useQuery({
    queryKey:["review-formats"],queryFn:()=>fetchApi<{converter:boolean}>("/ats/reviews/formats"),
    enabled:!!userData?.user.id && !userData.user.isDemo,retry:false,
  });
  const fileName = (resumeFile?.name || resumes.find(r=>String(r.id)===selectedVaultId)?.filename || "").toLowerCase();
  const isPdf = fileName.endsWith(".pdf");
  const isTex = fileName.endsWith(".tex");
  const [ocr,setOcr] = useState(false);
  const canReview = isPdf || (formats?.converter && (fileName.endsWith(".docx") || isTex));
  async function startPdf(){
    setSavingPdf(true);
    setPdfError("");
    try {
      if(resumeFile?.size > 3145728) throw new Error("Select a PDF under 3 MB.");
      const source = resumeFile ? await new Promise<string>((resolve,reject)=>{
        const reader = new FileReader();
        reader.onload=()=>resolve(String(reader.result).split(",")[1]);
        reader.onerror=()=>reject(new Error("Unable to read PDF"));
        reader.readAsDataURL(resumeFile);
      }) : undefined;
      const {id}=await fetchApi<{id:string}>("/ats/reviews",{method:"POST",body:JSON.stringify({
        kind:isPdf?(ocr?"ocr":"pdf"):isTex?"tex":"docx",source,vaultId:resumeFile?undefined:selectedVaultId,jd:jobDesc,
        jobTitle:jobTitle.trim()||undefined,
        companyName:companyName.trim()||undefined,
        jobUrl:jobDesc.startsWith(sessionStorage.getItem("rt_listing")||"---")?sessionStorage.getItem("rt_url"):undefined
      })});
      navigate("/resume-tailor?review="+id);
    } catch(e){setPdfError(String(e))} finally {setSavingPdf(false)}
  }

  // Helper to compute countdown text from an unlock ISO timestamp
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

  // Load user-specific daily limit status from localStorage (12h timestamp-based auto-expiry)
  useEffect(() => {
    const userPrefix = userData?.user?.email || "anonymous";
    const storageKey = `tailor_limit_unlock_${userPrefix}`;
    const isPro = userData?.user?.plan === "pro" || localStorage.getItem("outly_premium_user") === "true";

    if (isPro) {
      setIsLimitExceeded(false);
    } else {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const unlockTime = new Date(stored).getTime();
        if (Date.now() >= unlockTime) {
          localStorage.removeItem(storageKey);
          setIsLimitExceeded(false);
          setUnlockAtTime(null);
        } else {
          setIsLimitExceeded(true);
          setUnlockAtTime(stored);
          setCountdownText(getCountdown(stored));
        }
      } else {
        setIsLimitExceeded(false);
      }
    }
  }, [userData]);

  // Tick countdown every second and auto-unlock when time passes
  useEffect(() => {
    if (!unlockAtTime) return;
    
    // Initial call to set the live state immediately on mount or key change
    setCountdownText(getCountdown(unlockAtTime));

    const timer = setInterval(() => {
      const diff = new Date(unlockAtTime).getTime() - Date.now();
      if (diff <= 0) {
        setIsLimitExceeded(false);
        setUnlockAtTime(null);
        setCountdownText("");
        const userPrefix = userData?.user?.email || "anonymous";
        localStorage.removeItem(`tailor_limit_unlock_${userPrefix}`);
        clearInterval(timer);
      } else {
        setCountdownText(getCountdown(unlockAtTime));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [unlockAtTime, userData]);

  // Drag and Drop event handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isLimitExceeded) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (isLimitExceeded) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processResumeFile(file);
    }
  };

  const processResumeFile = async (file: File) => {
    if (isLimitExceeded) {
      window.dispatchEvent(new CustomEvent("outly_limit_exceeded", {
        detail: {
          code: "LIMIT_TAILOR_EXCEEDED",
          message: "Free tier is limited to 3 tailor attempts per 12 hours. Upgrade to Outly Pro for unlimited tailoring."
        }
      }));
      return;
    }

    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "txt" && ext !== "pdf" && ext !== "docx" && !(formats?.converter && ext==="tex")) {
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

    setOcr(false);
    setResumeFile(file);
    void saveCachedFile("rt_resumeFile", file);
    setSelectedVaultId("custom");
    setLoading(true);
    setTailoredResult(null);
    setMatchedKeywords([]);
    setMissingKeywords({ hard_skills: [], soft_skills: [], tools_technologies: [] });
    setSources([]);

    try {
      if(ext==="tex"){
        setResumeText(await file.text());
        setIsValidResume(null);
        return;
      }
      const parsed = await api.ats.parseFile(file);
      setResumeText(parsed.content);
      const validation = validateResumeTextClient(parsed.content);
      if (!validation.isValid) {
        setIsValidResume(false);
        setResumeValidationError(validation.error || null);
      } else {
        toast({
          title: "Uploaded successfully",
          description: `Successfully processed "${file.name}"`,
        });
        setIsValidResume(true);
        setResumeValidationError(null);
      }
    } catch (err) {
      try {
        const text = await file.text();
        setResumeText(text);
        const validation = validateResumeTextClient(text);
        if (!validation.isValid) {
          setIsValidResume(false);
          setResumeValidationError(validation.error || null);
        } else {
          toast({
            title: "Uploaded successfully",
            description: `Successfully processed "${file.name}"`,
          });
          setIsValidResume(true);
          setResumeValidationError(null);
        }
      } catch (innerErr) {
        toast({
          variant: "destructive",
          title: "File Reading Error",
          description: "Could not parse or read this file format. Please upload .txt, .pdf, or .docx.",
        });
        setResumeFile(null);
        setResumeText(null);
        setIsValidResume(null);
        setResumeValidationError(null);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processResumeFile(file);
    }
  };

  const handleFilesSelect = (selectedFiles: File[]) => {
    const file = selectedFiles[0];
    if (file) {
      processResumeFile(file);
    }
  };

  const handleVaultSelect = (idStr: string) => {
    setSelectedVaultId(idStr);
    setResumeFile(null);
    void clearCachedFile("rt_resumeFile");
    setTailoredResult(null);
    setMatchedKeywords([]);
    setMissingKeywords({ hard_skills: [], soft_skills: [], tools_technologies: [] });
    setSources([]);
    setModificationsSummary([]);
    if (idStr === "custom") {
      setResumeText(null);
      setIsValidResume(null);
      setResumeValidationError(null);
    } else {
      const found = resumes.find(r => String(r.id) === idStr);
      if (found && found.content) {
        setResumeText(found.content);
        const validation = validateResumeTextClient(found.content);
        if (!validation.isValid) {
          setIsValidResume(false);
          setResumeValidationError(validation.error || null);
        } else {
          setIsValidResume(true);
          setResumeValidationError(null);
        }
      }
    }
  };

  const handleTailor = async () => {
    if (isLimitExceeded) {
      window.dispatchEvent(new CustomEvent("outly_limit_exceeded", {
        detail: {
          code: "LIMIT_TAILOR_EXCEEDED",
          message: "Free tier is limited to 3 resume tailorings per 12 hours."
        }
      }));
      return;
    }
    if (!resumeText) {
      toast({
        variant: "destructive",
        title: "Resume missing",
        description: "Please upload or select a resume first.",
      });
      return;
    }
    if (!jobDesc.trim()) {
      toast({
        variant: "destructive",
        title: "Job description missing",
        description: "Please paste the target job description.",
      });
      return;
    }

    setTailoring(true);
    try {
      const response = await api.ats.tailor(resumeText, jobDesc);
      setTailoredResult(response.tailoredResume);
      setMatchedKeywords(response.matchedKeywords || []);
      setMissingKeywords(response.missingKeywords || { hard_skills: [], soft_skills: [], tools_technologies: [] });
      setSources(response.sources || []);
      setModificationsSummary(response.modificationsSummary || []);
      setTailoredAt(new Date().toISOString());
      setIsEditing(false);
      toast({
        title: "Resume Tailored Successfully!",
        description: "The AI optimized version and keyword insights are ready.",
      });
      window.dispatchEvent(new CustomEvent("outly-notification", {
        detail: {
          title: "Resume Tailored",
          description: "Your resume has been successfully tailored for the target job description."
        }
      }));
    } catch (err) {
      const errStr = String(err);
      const isLimitError = errStr.includes("LIMIT_TAILOR_EXCEEDED") || errStr.toLowerCase().includes("limit reached");
      
      if (isLimitError) {
        setIsLimitExceeded(true);
        const unlockIso = (err as {data?:{unlockAt?:string}})?.data?.unlockAt || null;
        if (unlockIso) {
          setUnlockAtTime(unlockIso);
          setCountdownText(getCountdown(unlockIso));
          const userPrefix = userData?.user?.email || "anonymous";
          localStorage.setItem(`tailor_limit_unlock_${userPrefix}`, unlockIso);
        }
      } else {
        const isAiError = errStr.includes("Gemini") || errStr.includes("GoogleGenerativeAI") || errStr.includes("evaluations failed") || errStr.includes("rate limit") || errStr.includes("404");
        if (isAiError) {
          setShowAiErrorModal(true);
        } else {
          toast({
            variant: "destructive",
            title: "Tailoring Failed",
            description: errStr,
          });
        }
      }
    } finally {
      setTailoring(false);
    }
  };

  const handleCopy = () => {
    if (!tailoredResult) return;
    navigator.clipboard.writeText(tailoredResult);
    setCopied(true);
    toast({
      title: "Copied to clipboard",
      description: "Tailored resume markdown copied successfully.",
    });
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!tailoredResult) return;
    const blob = new Blob([tailoredResult], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "tailored_resume.md";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast({
      title: "File Downloaded",
      description: "Tailored resume saved as tailored_resume.md.",
    });
  };

  const handleSaveToVault = async () => {
    if (!tailoredResult) return;
    
    const originalLabel = resumeFile 
      ? resumeFile.name.replace(/\.[^/.]+$/, "") 
      : (resumes.find(r => String(r.id) === selectedVaultId)?.label || "Resume");
    
    const defaultLabel = `${originalLabel} (Tailored)`;
    const label = window.prompt("Enter a name/label to save this tailored resume in your Vault:", defaultLabel);
    
    if (label === null) return; // User cancelled
    const finalLabel = label.trim() || defaultLabel;

    setSavingToVault(true);
    try {
      await api.resume.create({
        filename: "tailored_resume.md",
        label: finalLabel,
        content: tailoredResult,
      });
      
      // Invalidate the cache to reload the vault dropdown
      await queryClient.invalidateQueries({ queryKey: ["resume", "list"] });
      
      toast({
        title: "Saved to Vault",
        description: `Successfully saved "${finalLabel}" to your Resume Vault.`,
      });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Save Failed",
        description: String(err),
      });
    } finally {
      setSavingToVault(false);
    }
  };

  const jobInfo = parseJobInfo(jobDesc);
  const tailoredAgoText = getTailoredAgo(tailoredAt);

  const flatMissingKeywords: string[] = Array.isArray(missingKeywords)
    ? missingKeywords
    : [
        ...(missingKeywords?.hard_skills || []),
        ...(missingKeywords?.tools_technologies || []),
        ...(missingKeywords?.soft_skills || [])
      ];

  const totalKeywords = matchedKeywords.length + flatMissingKeywords.length;
  const matchPercentage = totalKeywords > 0
    ? Math.round((matchedKeywords.length / totalKeywords) * 100)
    : (matchedKeywords.length > 0 ? 100 : 0);

  const reviewHistory = !!history.data?.length && (
    <details className="rounded-[8px] border border-zinc-200 bg-zinc-50/70 px-3.5 py-2 text-[12.5px]">
      <summary className="cursor-pointer font-medium text-zinc-700 select-none">
        Recent PDF reviews ({history.data.length})
      </summary>
      <div className="mt-2 divide-y divide-zinc-200/80 border-t border-zinc-200/80">
        {history.data.map((item) => (
          <div key={item._id} className="flex items-center justify-between gap-3 py-2">
            <button
              type="button"
              className="text-left text-zinc-800 hover:text-[#0f766e] hover:underline cursor-pointer bg-transparent border-0 p-0 text-[12.5px] font-medium"
              onClick={() => navigate("/resume-tailor?review=" + item._id)}
            >
              {item.name}{" "}
              <span className="font-normal text-zinc-500">
                · {new Date(item.createdAt).toLocaleString()} · {item.status}
              </span>
            </button>
            <button
              type="button"
              className="text-[11.5px] text-zinc-500 hover:text-red-600 cursor-pointer bg-transparent border-0 p-0 shrink-0"
              onClick={async () => {
                if (!confirm("Delete this review and its saved PDF copies?")) return;
                try {
                  await fetchApi("/ats/reviews/" + item._id, { method: "DELETE" });
                  await history.refetch();
                } catch (e) {
                  setPdfError(String(e));
                }
              }}
            >
              Delete
            </button>
          </div>
        ))}
      </div>
    </details>
  );

  if (tailoredResult && !isEditing) {
    return (
      <div className="tailor-page tailor-result-page landing-style-page resume-workspace-page mx-auto w-full max-w-6xl px-4 sm:px-6 py-4 sm:py-8 space-y-6 animate-fade-in pb-20 font-sans">
      {reviewHistory}
      {/* Top Header */}
        <div className="tailor-page-header flex flex-col sm:flex-row sm:items-start justify-between gap-4 text-left">
          <div className="tailor-job-context">
            <h1 className="text-[18px] font-semibold text-zinc-950 tracking-[-0.02em]">
              {jobTitle.trim() || jobInfo.title}
            </h1>
            <p className="text-[12.5px] text-zinc-500 mt-0.5">
              {companyName.trim() || jobInfo.company} · {jobInfo.location} — {tailoredAgoText}
            </p>
          </div>

          <button
            onClick={() => setIsEditing(true)}
            className="tailor-retailor self-start bg-foreground hover:bg-foreground/90 text-background text-xs font-semibold px-4 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors shrink-0"
          >
            Re-tailor <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="tailor-separator" />

        {/* Main Content Grid */}
        <div className="tailor-result-grid grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Tailored resume */}
          <div className="tailor-resume-result lg:col-span-8 space-y-3">
            <div className="tailor-result-section-header flex items-center justify-between">
              <h2 className="text-[13px] font-bold text-foreground">Tailored resume</h2>
              <div className="flex items-center gap-4">
                <button
                  onClick={handleCopy}
                  className="tailor-tool-button text-muted-foreground hover:text-foreground text-xs flex items-center gap-1.5 transition-colors cursor-pointer font-medium"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
                <button
                  onClick={handleDownload}
                  className="tailor-tool-button text-muted-foreground hover:text-foreground text-xs flex items-center gap-1.5 transition-colors cursor-pointer font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  onClick={handleSaveToVault}
                  disabled={savingToVault}
                  className="tailor-tool-button text-muted-foreground hover:text-foreground text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 font-medium"
                >
                  {savingToVault ? <Spinner size={14} className="text-current" /> : <Save className="w-3.5 h-3.5" />}
                  <span>{savingToVault ? "Saving..." : "Save"}</span>
                </button>
              </div>
            </div>

            <div className="tailor-resume-output rounded-[8px] border border-zinc-200 bg-white p-6 sm:p-8 min-h-[540px] overflow-x-auto text-left">
              <pre className="whitespace-pre-wrap font-mono text-[12px] sm:text-[13px] leading-relaxed text-foreground/90 select-text font-normal">
                {tailoredResult}
              </pre>
            </div>
          </div>

          {/* Right Column: Keyword Match */}
          <div className="tailor-keyword-panel lg:col-span-4 text-left">
            <div className="tailor-match-summary">
              <span className="text-[11px] font-bold tracking-[0.2em] text-muted-foreground uppercase block">
                KEYWORD MATCH
              </span>
              <div className="tailor-match-number mt-2 flex items-baseline gap-1">
                <span className="text-5xl sm:text-6xl font-bold tracking-tight text-foreground leading-none">
                  {matchPercentage}
                </span>
                <span className="text-2xl font-semibold text-muted-foreground">%</span>
              </div>
              <p className="text-[12px] text-muted-foreground font-medium mt-2">
                {matchedKeywords.length} of {Math.max(matchedKeywords.length, totalKeywords)} keywords from the job description
              </p>
              <div className="tailor-match-track w-full h-1 bg-secondary rounded-full overflow-hidden mt-3">
                <div
                  className="h-full bg-foreground rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(5, matchPercentage))}%` }}
                />
              </div>
            </div>

            <section className="tailor-modifications" aria-labelledby="tailor-modifications-title">
              <div className="tailor-modifications-heading">
                <h2 id="tailor-modifications-title">AI changes made</h2>
                <span>{modificationsSummary.length}</span>
              </div>
              {modificationsSummary.length > 0 ? (
                <ol className="tailor-modifications-list">
                  {modificationsSummary.map((modification, index) => (
                    <li key={`${index}-${modification}`}>{modification}</li>
                  ))}
                </ol>
              ) : (
                <p className="tailor-modifications-empty">
                  No change summary was returned for this tailoring. Re-tailor to generate a new summary.
                </p>
              )}
            </section>

            <div className="tailor-keyword-divider" />

            {/* Missing Section */}
            <div className="tailor-keyword-group tailor-keyword-missing">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-foreground">Missing</span>
                <span className="text-xs text-muted-foreground font-mono">{flatMissingKeywords.length}</span>
              </div>
              <div className="tailor-keyword-list flex flex-wrap gap-x-3.5 gap-y-2 mt-3 text-xs text-foreground/85 leading-relaxed">
                {flatMissingKeywords.length > 0 ? (
                  flatMissingKeywords.map((kw, i) => (
                    <span key={i} className="tailor-keyword inline-flex items-center gap-1.5">
                      {kw}
                    </span>
                  ))
                ) : (
                  <span className="text-muted-foreground italic text-[11px]">No missing critical keywords detected</span>
                )}
              </div>
            </div>

            <div className="tailor-keyword-divider" />

            {/* Matched Section */}
            <div className="tailor-keyword-group tailor-keyword-matched">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-foreground">Matched</span>
                <span className="text-xs text-muted-foreground font-mono">{matchedKeywords.length}</span>
              </div>
              <div className="tailor-keyword-list flex flex-wrap gap-x-3.5 gap-y-2 mt-3 text-xs text-foreground/85 leading-relaxed">
                {matchedKeywords.length > 0 ? (
                  matchedKeywords.map((kw, i) => (
                    <span key={i} className="tailor-keyword inline-flex items-center gap-1.5">
                      {kw}
                    </span>
                  ))
                ) : (
                  <span className="text-muted-foreground italic text-[11px]">No matched keywords yet</span>
                )}
              </div>
            </div>
          </div>
        </div>

        <AiErrorModal open={showAiErrorModal} onClose={() => setShowAiErrorModal(false)} />
      </div>
    );
  }

  return (
    <div className="tailor-page tailor-editor-page landing-style-page resume-workspace-page mx-auto w-full max-w-6xl px-4 sm:px-6 py-5 sm:py-7 space-y-5 pb-16 text-left font-sans">
      
      {reviewHistory}
      {/* Top Header */}
      <div className="tailor-page-header flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left border-b border-zinc-200 pb-4">
        <div>
          <h1 className="text-[18px] font-semibold text-zinc-950 tracking-[-0.02em]">
            Resume Tailor Studio
          </h1>
          <p className="text-[12.5px] text-zinc-500 mt-0.5">
            Provide your target role and resume to open the line-by-line review workspace.
          </p>
        </div>

        {tailoredResult && (
          <button
            onClick={() => setIsEditing(false)}
            className="self-start text-[12px] text-zinc-600 hover:text-zinc-950 flex items-center gap-1.5 font-medium cursor-pointer transition-colors"
          >
            ← Back to tailored resume
          </button>
        )}
      </div>

      {formats?.converter && <details className="text-[12.5px] text-zinc-600">
        <summary className="cursor-pointer font-medium text-zinc-800">Start with a LaTeX template</summary>
        <p className="mt-1 text-zinc-500">Download and customize a source file, then upload your edited .tex document.</p>
        <div className="mt-1 flex gap-3">
          <a download className="underline text-[#0f766e]" href="/templates/classic.tex">Classic</a>
          <a download className="underline text-[#0f766e]" href="/templates/modern.tex">Modern</a>
        </div>
      </details>}
      {/* INPUT WORKSPACE (Side by Side columns) */}
      <div className="tailor-input-grid grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        
        {/* Left Column: 01 Job description */}
        <div className="tailor-input-column flex flex-col">
          <div className="tailor-field-card flex flex-col gap-3">
            {/* Inside-card Header */}
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-100">
              <div className="min-w-0">
                <h2 className="text-[13px] font-semibold text-zinc-950 leading-tight">
                  Target Role & Job Description
                </h2>
                <p className="text-[11.5px] text-zinc-500 mt-0.5 leading-snug">
                  Role context improves keyword classification and section alignment
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      if (!navigator.clipboard?.readText) {
                        jdTextareaRef.current?.focus();
                        toast({
                          title: "Paste manually",
                          description: "Tap inside the box and paste (Ctrl+V or long-press → Paste).",
                        });
                        return;
                      }
                      const clipText = await navigator.clipboard.readText();
                      if (!clipText || !clipText.trim()) {
                        toast({
                          title: "Clipboard is empty",
                          description: "Copy a job description first, then tap Paste.",
                        });
                        return;
                      }
                      setJobDesc(clipText);
                      jdTextareaRef.current?.focus();
                      toast({
                        title: "Job description pasted",
                        description: "Loaded from your clipboard.",
                      });
                    } catch {
                      jdTextareaRef.current?.focus();
                      toast({
                        title: "Clipboard permission needed",
                        description: "Allow clipboard access or paste directly inside the box.",
                      });
                    }
                  }}
                  title="Paste last copied job description"
                  aria-label="Paste last copied job description"
                  className="inline-flex items-center gap-1 rounded-[6px] border border-zinc-200 bg-white hover:bg-zinc-50 px-2.5 h-7 text-[11.5px] font-medium text-zinc-700 transition-colors cursor-pointer touch-manipulation"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-[#0f766e]" />
                  <span>Paste</span>
                </button>
                {jobDesc.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setJobDesc("");
                      jdTextareaRef.current?.focus();
                    }}
                    title="Clear job description"
                    className="inline-flex items-center justify-center rounded-[6px] border border-zinc-200 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-600 h-7 w-7 text-zinc-500 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Job Title & Company Context */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 mb-1" htmlFor="rt-job-title">
                  Job title
                </label>
                <input
                  id="rt-job-title"
                  type="text"
                  value={jobTitle}
                  onChange={(e) => {
                    setJobTitle(e.target.value);
                    sessionStorage.setItem("rt_jobTitle", e.target.value);
                  }}
                  placeholder="e.g. Senior Backend Engineer"
                  className="w-full h-8 rounded-[6px] border border-zinc-200 bg-zinc-50/60 px-2.5 text-[12.5px] text-zinc-900 placeholder:text-zinc-400 focus:border-[#0f766e] focus:bg-white focus:outline-none transition-colors"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 mb-1" htmlFor="rt-company-name">
                  Company name
                </label>
                <input
                  id="rt-company-name"
                  type="text"
                  value={companyName}
                  onChange={(e) => {
                    setCompanyName(e.target.value);
                    sessionStorage.setItem("rt_companyName", e.target.value);
                  }}
                  placeholder="e.g. Stripe"
                  className="w-full h-8 rounded-[6px] border border-zinc-200 bg-zinc-50/60 px-2.5 text-[12.5px] text-zinc-900 placeholder:text-zinc-400 focus:border-[#0f766e] focus:bg-white focus:outline-none transition-colors"
                />
              </div>
            </div>

            {/* Inner Textarea Box */}
            <div className="flex-1 flex flex-col rounded-[6px] border border-zinc-200 bg-zinc-50/60 p-2.5 focus-within:border-[#0f766e] focus-within:bg-white transition-colors min-h-0">
              <textarea
                ref={jdTextareaRef}
                className="flex-1 w-full resize-none border-0 bg-transparent text-[13px] leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:outline-none min-h-[190px]"
                placeholder={`Paste the full job description here...\n\nInclude required skills, responsibilities, and qualifications for accurate keyword analysis.`}
                value={jobDesc}
                onChange={(e) => setJobDesc(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && (e.key === "a" || e.key === "A")) {
                    e.currentTarget.select();
                  }
                }}
              />
              <div className="flex items-center justify-between pt-2 border-t border-zinc-200/70 mt-2">
                <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                  {jobDesc.trim() ? `${jobDesc.trim().split(/\s+/).length} words` : "0 words"}
                </span>
                {jobDesc.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (jdTextareaRef.current) {
                        jdTextareaRef.current.focus();
                        jdTextareaRef.current.select();
                      }
                    }}
                    className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 cursor-pointer"
                  >
                    Select all
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: 02 Your resume */}
        <div className="tailor-input-column flex flex-col">
          <div className="tailor-field-card tailor-resume-card flex flex-col overflow-hidden gap-3">
            {/* Inside-card Header */}
            <div className="pb-2.5 border-b border-zinc-100">
              <h2 className="text-[13px] font-semibold text-zinc-950 leading-tight">
                Resume Source
              </h2>
              <p className="text-[11.5px] text-zinc-500 mt-0.5 leading-snug">
                Upload a PDF/DOCX file or choose a saved resume from your Vault
              </p>
            </div>

            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              accept={formats?.converter?".pdf,.docx,.tex,.txt":".pdf,.docx,.txt"}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) processResumeFile(file);
                e.target.value = "";
              }}
            />

            {loading ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-3">
                <Loader2 className="w-6 h-6 animate-spin text-neutral-700" />
                <div className="space-y-1">
                  <p className="text-xs font-medium text-neutral-800">Uploading resume...</p>
                </div>
              </div>
            ) : !resumeFile && selectedVaultId === "custom" ? (
              isLimitExceeded ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center select-none">
                  <Lock className="w-6 h-6 text-neutral-400 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-neutral-800">Limit Reached{countdownText ? ` · Unlocks in ${countdownText}` : " (3/3)"}</p>
                  <p className="text-[11px] text-neutral-500 max-w-xs mx-auto mt-1 mb-3">
                    You've used your free tailor attempts. Upgrade to Pro for unlimited tailoring.
                  </p>
                  <Button
                    size="sm"
                    onClick={() => navigate("/pricing")}
                    className="bg-neutral-900 hover:bg-neutral-800 text-white text-xs px-4 h-8 rounded-lg cursor-pointer"
                  >
                    Upgrade to Pro
                  </Button>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`flex-1 flex flex-col items-center justify-center text-center p-6 rounded-[6px] border border-dashed transition-colors cursor-pointer min-h-[240px] ${
                    isDragging
                      ? "border-[#0f766e] bg-[#0f766e]/[0.04]"
                      : "border-zinc-300 bg-zinc-50/60 hover:border-[#0f766e]/60 hover:bg-zinc-50"
                  }`}
                >
                  <div className="w-9 h-9 rounded-[6px] border border-zinc-200 bg-white text-zinc-700 flex items-center justify-center mb-3">
                    <Upload className="w-4 h-4" />
                  </div>
                  <p className="text-[13.5px] font-medium text-zinc-900">
                    Drop your resume here or{" "}
                    <span className="text-[#0f766e] underline underline-offset-4">browse</span>
                  </p>
                  <p className="text-[11.5px] text-zinc-500 mt-1.5">
                    PDF, DOCX, TXT{formats?.converter?", TEX":""} · up to 3 MB for PDF studio
                  </p>

                  {resumes.length > 0 && (
                    <div className="mt-5 w-full max-w-xs" onClick={(e) => e.stopPropagation()}>
                      <select
                        className="w-full text-[11.5px] bg-white border border-neutral-200 rounded-lg px-3 py-2 text-neutral-700 shadow-xs focus:outline-none focus:border-emerald-600/50 cursor-pointer"
                        value={selectedVaultId}
                        onChange={(e) => handleVaultSelect(e.target.value)}
                      >
                        <option value="custom">Or select from Vault...</option>
                        {resumes.map((r) => (
                          <option key={r.id} value={String(r.id)}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )
            ) : (
              /* Single-block Resume Preview */
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-black/[0.06] gap-2">
                  <span className="truncate text-xs font-medium text-neutral-800 flex items-center gap-1.5 min-w-0">
                    <FileText className="h-3.5 w-3.5 text-neutral-500 shrink-0" />
                    <span className="truncate">{resumeFile ? resumeFile.name : (resumes.find(r => String(r.id) === selectedVaultId)?.label || "Vault Resume")}</span>
                  </span>
                  
                  <div className="flex items-center gap-1.5 shrink-0">
                    {resumes.length > 0 && (
                      <select
                        className="text-[11px] bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 rounded-md px-2 py-1 text-neutral-700 focus:outline-none focus:border-neutral-400 cursor-pointer max-w-[125px] sm:max-w-[150px] truncate transition-colors"
                        value={selectedVaultId}
                        onChange={(e) => {
                          if (e.target.value === "upload_new") {
                            if (fileInputRef.current) fileInputRef.current.value = "";
                            fileInputRef.current?.click();
                          } else {
                            handleVaultSelect(e.target.value);
                          }
                        }}
                      >
                        <option value="custom" disabled>Switch resume...</option>
                        {resumes.map((r) => (
                          <option key={r.id} value={String(r.id)}>
                            {r.label}
                          </option>
                        ))}
                        <option value="upload_new">+ Upload file...</option>
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (fileInputRef.current) fileInputRef.current.value = "";
                        fileInputRef.current?.click();
                      }}
                      className="text-neutral-700 hover:text-neutral-950 bg-neutral-100 hover:bg-neutral-200 text-[11px] font-medium px-2.5 py-1 rounded-md transition-colors flex items-center gap-1 cursor-pointer"
                      title="Select another resume file"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span className="hidden sm:inline">Select another resume</span>
                      <span className="sm:hidden">Change</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setResumeFile(null);
                        void clearCachedFile("rt_resumeFile");
                        setResumeText(null);
                        setSelectedVaultId("custom");
                        setIsValidResume(null);
                        setResumeValidationError(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                      className="text-neutral-400 hover:text-red-600 text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors p-1 rounded hover:bg-red-50"
                      title="Remove resume"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto bg-white">
                  {isValidResume === false ? (
                    <div className="flex flex-col items-center justify-center p-4 text-center h-full">
                      <AlertCircle className="w-6 h-6 text-amber-600 mb-2" />
                      <p className="text-xs font-semibold text-neutral-800">Invalid Resume Format</p>
                      <p className="text-[11px] text-neutral-500 mt-1 max-w-xs">
                        {resumeValidationError || "Document does not contain standard resume sections (Experience, Education, Skills)."}
                      </p>
                    </div>
                  ) : resumeFile && (resumeFile.type.toLowerCase().includes("pdf") || resumeFile.name.toLowerCase().endsWith(".pdf")) ? (
                    <PdfViewer file={resumeFile} maxHeight="max-h-[385px]" />
                  ) : !resumeFile && resumes.find(r => String(r.id) === selectedVaultId)?.filename.toLowerCase().endsWith(".pdf") ? (
                    <PdfViewer url={api.resume.getFileUrl(selectedVaultId)} maxHeight="max-h-[385px]" />
                  ) : (
                    <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-neutral-700 p-4">
                      {resumeText}
                    </pre>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="tailor-inline-cta space-y-2">
            {(resumeFile || selectedVaultId !== "custom" || (resumeText && resumeText.trim().length > 0)) && !jobDesc.trim() && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-[6px] border border-amber-200 bg-amber-50/70 px-3 py-2 text-[12px] text-amber-900"
              >
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Resume ready. Paste the full <strong>Job description</strong> (plus optional job title and company) to launch analysis.
                </span>
              </div>
            )}
            {pdfError && <p role="alert" className="text-xs text-red-600">{pdfError}</p>}
            {formats?.converter && isPdf && <label className="block text-xs text-zinc-600">
              <input type="checkbox" checked={ocr} onChange={e=>setOcr(e.target.checked)}/> Scanned PDF · use English OCR and replace layout with a single-column template
            </label>}
            {canReview && !userData?.user.isDemo && (
              <button
                type="button"
                onClick={startPdf}
                disabled={loading || savingPdf || tailoring || !jobDesc.trim()}
                className="w-full h-9 rounded-[6px] bg-[#0f766e] hover:bg-[#0d625c] disabled:opacity-45 text-white text-[12.5px] font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {savingPdf ? "Preparing studio…" : isPdf && !ocr ? "Open in Resume Studio (Preserve PDF Layout)" : "Convert & Open in Studio"}
              </button>
            )}
            <button
              style={isTex ? { display: "none" } : undefined}
              onClick={handleTailor}
              disabled={savingPdf || tailoring || !resumeText || !jobDesc.trim() || isValidResume === false}
              className={`w-full h-9 rounded-[6px] text-[12.5px] font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 ${
                canReview && !userData?.user.isDemo
                  ? "border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700"
                  : "bg-[#0f766e] hover:bg-[#0d625c] text-white"
              }`}
            >
              {tailoring ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Tailoring{tailoringDots}
                </>
              ) : (
                <>
                  {isPdf ? "Tailor plain text instead" : "Tailor resume"} <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Subtle helper note below input columns */}
      <p className="text-xs text-neutral-500 pt-1">
        {!jobDesc.trim() && !resumeText
          ? "Paste the job description and add your resume to continue."
          : !jobDesc.trim()
          ? "Paste the target job description to continue."
          : !resumeText
          ? "Add your resume to continue."
          : isValidResume === false
          ? "Please provide a valid resume file to continue."
          : "Ready to tailor your resume."}
      </p>

      {tailoring && (
        <div className="w-full bg-white border border-zinc-200 rounded-[8px] p-8 text-center space-y-2.5">
          <Loader2 className="h-5 w-5 animate-spin text-[#0f766e] mx-auto" />
          <div className="space-y-1 max-w-sm mx-auto">
            <h3 className="text-[13px] font-medium text-zinc-900">Analyzing requirements & tailoring{tailoringDots}</h3>
            <p className="text-[12px] text-zinc-500 leading-relaxed font-normal">
              Parsing JD keywords and aligning bullet phrasing. Usually takes 10–15 seconds.
            </p>
          </div>
        </div>
      )}

      <AiErrorModal open={showAiErrorModal} onClose={() => setShowAiErrorModal(false)} />

    </div>
  );
}
