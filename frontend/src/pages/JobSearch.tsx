import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { m, AnimatePresence } from "motion/react";
import { dur, ease } from "@/lib/motion-tokens";
import { api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import JobsEmptyIllustration from "@/components/JobsEmptyIllustration";
import linkedinLogo from "@/assets/logos/linkedin-icon.svg";
import naukriBoardLogo from "@/assets/logos/jobboards/naukri.ico";
import wellfoundLogo from "@/assets/logos/wellfound.svg";
import indeedLogo from "@/assets/logos/jobboards/indeed.svg";
import glassdoorLogo from "@/assets/logos/jobboards/glassdoor.svg";
import cutshortLogo from "@/assets/logos/jobboards/cutshort.ico";
import instahyreLogo from "@/assets/logos/jobboards/instahyre.ico";
import founditLogo from "@/assets/logos/jobboards/foundit.ico";
import monsterLogo from "@/assets/logos/jobboards/monster.svg";
import shineLogo from "@/assets/logos/jobboards/shine.ico";
import timesJobsLogo from "@/assets/logos/jobboards/timesjobs.ico";
import remotiveLogo from "@/assets/logos/jobboards/remotive.ico";
import remoteOkLogo from "@/assets/logos/jobboards/remoteok.ico";
import flexJobsLogo from "@/assets/logos/jobboards/flexjobs.ico";
import handshakeLogo from "@/assets/logos/jobboards/handshake.ico";
import diceLogo from "@/assets/logos/jobboards/dice.ico";
import {
  Search,
  Building,
  Briefcase,
  MapPin,
  ExternalLink,
  Loader2,
  Check,
  Lock,
  Bookmark,
  ArrowLeft,
  Sparkles,
  X,
  Kanban,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import "./JobSearch.css";

interface ScrapedJob {
  id?: string;
  title: string;
  company: string;
  location: string;
  source: string;
  url: string;
  experience?: string;
  salary?: string;
  description?: string;
}

const JOB_BOARDS = [
  { id: "linkedin", name: "LinkedIn Jobs", badge: "MNC & Corporate", domain: "linkedin.com", logo: linkedinLogo },
  { id: "wellfound", name: "Wellfound", badge: "Startup Careers", domain: "wellfound.com", logo: wellfoundLogo },
  { id: "naukri", name: "Naukri.com", badge: "Pan-India Hiring", domain: "naukri.com", logo: naukriBoardLogo },
  { id: "cutshort", name: "Cutshort", badge: "AI Tech Matching", domain: "cutshort.io", logo: cutshortLogo },
  { id: "indeed", name: "Indeed", badge: "Global Listings", domain: "indeed.com", logo: indeedLogo },
  { id: "glassdoor", name: "Glassdoor", badge: "Salaries & Reviews", domain: "glassdoor.com", logo: glassdoorLogo },
  { id: "instahyre", name: "Instahyre", badge: "Curated Tech", domain: "instahyre.com", logo: instahyreLogo },
  { id: "foundit", name: "Foundit", badge: "APAC Roles", domain: "foundit.in", logo: founditLogo },
  { id: "monster", name: "Monster", badge: "Enterprise", domain: "monster.com", logo: monsterLogo },
  { id: "shine", name: "Shine", badge: "India Hiring", domain: "shine.com", logo: shineLogo },
  { id: "timesjobs", name: "TimesJobs", badge: "Corporate", domain: "timesjobs.com", logo: timesJobsLogo },
  { id: "remotive", name: "Remotive", badge: "Remote Tech", domain: "remotive.com", logo: remotiveLogo },
  { id: "remoteok", name: "Remote OK", badge: "Distributed Teams", domain: "remoteok.com", logo: remoteOkLogo },
  { id: "flexjobs", name: "FlexJobs", badge: "Flexible & Remote", domain: "flexjobs.com", logo: flexJobsLogo },
  { id: "handshake", name: "Handshake", badge: "Early Career", domain: "joinhandshake.com", logo: handshakeLogo },
  { id: "dice", name: "Dice", badge: "Engineering", domain: "dice.com", logo: diceLogo },
];

const SEARCH_STAGES = [
  { label: "Querying live job boards", detail: "Connecting across LinkedIn, Wellfound, Naukri, and Indeed" },
  { label: "Filtering role & location signals", detail: "Matching titles, seniority, and city or remote criteria" },
  { label: "Normalizing compensation & metadata", detail: "Deduplicating overlapping listings across portals" },
];

function getPortalMeta(source: string) {
  const normalized = (source || "").toLowerCase().trim();
  return JOB_BOARDS.find((b) => b.id === normalized || normalized.includes(b.id));
}

function formatSourceLabel(source: string): string {
  const match = getPortalMeta(source);
  if (match) return match.name;
  if (!source) return "Job Board";
  return source.charAt(0).toUpperCase() + source.slice(1);
}

function getRealSalary(salary?: string): string | null {
  if (!salary) return null;
  const trimmed = salary.trim();
  const lower = trimmed.toLowerCase();
  if (
    !trimmed ||
    lower.includes("undisclosed") ||
    lower === "not specified" ||
    lower === "n/a" ||
    lower === "na"
  ) {
    return null;
  }
  return trimmed;
}

function getJobKey(job: ScrapedJob, index?: number): string {
  return job.id || `${job.company}-${job.title}-${job.source}-${index ?? ""}`;
}

function CompanyLogo({
  company,
  source,
  size = "sm",
}: {
  company: string;
  source: string;
  size?: "sm" | "lg";
}) {
  const cleaned = (company || "")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "");

  const [src, setSrc] = useState(`https://logo.clearbit.com/${cleaned}.com`);
  const [fallbackStage, setFallbackStage] = useState(0);

  useEffect(() => {
    setSrc(`https://logo.clearbit.com/${cleaned}.com`);
    setFallbackStage(0);
  }, [cleaned, source]);

  const handleErr = () => {
    if (fallbackStage === 0) {
      setSrc(`https://www.google.com/s2/favicons?domain=${cleaned}.com&sz=128`);
      setFallbackStage(1);
    } else if (fallbackStage === 1) {
      const portal = getPortalMeta(source);
      if (portal?.logo) {
        setSrc(portal.logo);
        setFallbackStage(2);
      } else {
        setFallbackStage(3);
      }
    } else {
      setFallbackStage(3);
    }
  };

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    if (e.currentTarget.naturalWidth <= 1) {
      handleErr();
    }
  };

  const boxClass = size === "lg" ? "w-11 h-11 rounded-[8px]" : "w-8 h-8 rounded-[6px]";
  const imgClass = size === "lg" ? "h-7 w-7" : "h-5 w-5";
  const iconSize = size === "lg" ? 18 : 14;

  if (fallbackStage === 3 || !cleaned) {
    return (
      <div
        className={`${boxClass} bg-[var(--jobs-subtle)] text-[var(--jobs-ink-3)] border border-[var(--jobs-border)] flex items-center justify-center shrink-0`}
      >
        <Building size={iconSize} />
      </div>
    );
  }

  return (
    <div
      className={`${boxClass} bg-white border border-[var(--jobs-border)] flex items-center justify-center overflow-hidden shrink-0`}
    >
      <img
        src={src}
        alt={company}
        className={`${imgClass} object-contain shrink-0`}
        onLoad={handleLoad}
        onError={handleErr}
      />
    </div>
  );
}

export default function JobSearchPage() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useQuery({
    queryKey: ["settings"],
    queryFn: api.settings.get,
  });

  const { data: userData } = useQuery({
    queryKey: ["user"],
    queryFn: api.auth.me,
  });

  // Search State synced to sessionStorage
  const [scrapeRole, setScrapeRole] = useState(
    () => sessionStorage.getItem("job_search_role") || "Backend Engineer"
  );
  const [scrapeLocation, setScrapeLocation] = useState(
    () => sessionStorage.getItem("job_search_location") || "Bengaluru"
  );
  const [isScraping, setIsScraping] = useState(false);
  const [searchStage, setSearchStage] = useState(0);
  const [scrapedJobs, setScrapedJobs] = useState<ScrapedJob[]>(() => {
    try {
      const stored = sessionStorage.getItem("job_search_results");
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const [isLiveScrape, setIsLiveScrape] = useState(
    () => sessionStorage.getItem("job_search_is_live") === "true"
  );

  // Local view filters & selection
  const [selectedSource, setSelectedSource] = useState<string>("all");
  const [resultFilterText, setResultFilterText] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  useEffect(() => {
    sessionStorage.setItem("job_search_role", scrapeRole);
  }, [scrapeRole]);

  useEffect(() => {
    sessionStorage.setItem("job_search_location", scrapeLocation);
  }, [scrapeLocation]);

  useEffect(() => {
    sessionStorage.setItem("job_search_results", JSON.stringify(scrapedJobs));
  }, [scrapedJobs]);

  useEffect(() => {
    sessionStorage.setItem("job_search_is_live", String(isLiveScrape));
  }, [isLiveScrape]);

  useEffect(() => {
    if (!isScraping) {
      setSearchStage(0);
      return;
    }
    const timer = setInterval(() => {
      setSearchStage((prev) => (prev < SEARCH_STAGES.length - 1 ? prev + 1 : prev));
    }, 1800);
    return () => clearInterval(timer);
  }, [isScraping]);

  // Free-tier limit countdown
  const [isLimitExceeded, setIsLimitExceeded] = useState(false);
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [unlockAtTime, setUnlockAtTime] = useState<string | null>(null);
  const [countdownText, setCountdownText] = useState("");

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
    const userPrefix = userData?.user?.id || "anonymous";
    const storageKey = `job_search_limit_unlock_${userPrefix}`;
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
  }, [userData]);

  useEffect(() => {
    if (!unlockAtTime) return;
    setCountdownText(getCountdown(unlockAtTime));

    const timer = setInterval(() => {
      const diff = new Date(unlockAtTime).getTime() - Date.now();
      if (diff <= 0) {
        setIsLimitExceeded(false);
        setUnlockAtTime(null);
        setCountdownText("");
        const userPrefix = userData?.user?.id || "anonymous";
        localStorage.removeItem(`job_search_limit_unlock_${userPrefix}`);
        clearInterval(timer);
      } else {
        setCountdownText(getCountdown(unlockAtTime));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [unlockAtTime, userData]);

  // Tracked applications sync
  const [trackedJobIds, setTrackedJobIds] = useState<Record<string, boolean>>({});
  const { data: applications = [] } = useQuery({
    queryKey: ["applications"],
    queryFn: api.applications.list,
  });

  const trackJobMutation = useMutation({
    mutationFn: api.applications.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["applications"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard", "stats"] });
      toast({ title: "Saved to Job Tracker" });
    },
    onError: (err) => {
      toast({
        variant: "destructive",
        title: "Track Failed",
        description: String(err),
      });
    },
  });

  const deleteJobMutation = useMutation({
    mutationFn: api.applications.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["applications"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard", "stats"] });
      toast({ title: "Removed from Job Tracker" });
    },
    onError: (err) => {
      toast({
        variant: "destructive",
        title: "Remove Failed",
        description: String(err),
      });
    },
  });

  const handleScrapeJobs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLimitExceeded) {
      window.dispatchEvent(
        new CustomEvent("outly_limit_exceeded", {
          detail: {
            code: "LIMIT_JOB_SEARCH_EXCEEDED",
            message: "Free tier is limited to 3 job searches per 12 hours.",
          },
        })
      );
      return;
    }
    if (!scrapeRole.trim()) {
      toast({
        variant: "destructive",
        title: "Search Term Required",
        description: "Please enter a role to search for.",
      });
      return;
    }

    setIsScraping(true);
    setScrapedJobs([]);
    setSelectedSource("all");
    setResultFilterText("");
    setSelectedIndex(0);
    setMobileShowDetail(false);

    try {
      const res = await api.scraper.jobs(scrapeRole, scrapeLocation, "");
      setScrapedJobs(res.jobs || []);
      setIsLiveScrape(Boolean(res.isLive));
      toast({ title: "Job search updated" });
    } catch (err: any) {
      const errStr = String(err);
      const isLimitError =
        errStr.includes("LIMIT_JOB_SEARCH_EXCEEDED") ||
        errStr.toLowerCase().includes("limit reached");

      if (isLimitError) {
        setIsLimitExceeded(true);
        const unlockIso = err?.data?.unlockAt || null;
        if (unlockIso) {
          setUnlockAtTime(unlockIso);
          setCountdownText(getCountdown(unlockIso));
          const userPrefix = userData?.user?.id || "anonymous";
          localStorage.setItem(`job_search_limit_unlock_${userPrefix}`, unlockIso);
        }
      } else {
        toast({
          variant: "destructive",
          title: "Search Failed",
          description: errStr,
        });
      }
    } finally {
      setIsScraping(false);
    }
  };

  const handleTrackJob = (job: ScrapedJob) => {
    const jobKey = `${job.company}-${job.title}-${job.source}`;
    trackJobMutation.mutate({
      company: job.company,
      role: job.title,
      jd_url: job.url,
      stage: "saved",
      resume_version_used: null,
      notes: `Scraped from ${job.source}. Experience Level: ${job.experience || "N/A"}. Salary Estimate: ${job.salary || "N/A"}.`,
      email_history: "[]",
    });
    setTrackedJobIds((prev) => ({ ...prev, [jobKey]: true }));
  };

  const handleUntrackJob = (appId: string, jobKey: string) => {
    deleteJobMutation.mutate(appId, {
      onSuccess: () => {
        setTrackedJobIds((prev) => {
          const updated = { ...prev };
          delete updated[jobKey];
          return updated;
        });
      },
    });
  };

  const handleTailorResume = (job: ScrapedJob) => {
    const listing = `${job.title} at ${job.company}`;
    sessionStorage.setItem("rt_listing", listing);
    sessionStorage.setItem("rt_url", job.url);
    sessionStorage.setItem(
      "rt_jobDesc",
      `${listing}\n${typeof job.description === "string" ? job.description : ""}`
    );
    sessionStorage.removeItem("rt_tailoredResult");
    navigate("/resume-tailor");
  };

  // Source counts & filtered list
  const sourceCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    scrapedJobs.forEach((job) => {
      const key = (job.source || "other").toLowerCase().trim();
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).map(([id, count]) => ({
      id,
      label: formatSourceLabel(id),
      count,
    }));
  }, [scrapedJobs]);

  const filteredJobs = useMemo(() => {
    const query = resultFilterText.trim().toLowerCase();
    return scrapedJobs.filter((job) => {
      const sourceMatch =
        selectedSource === "all" ||
        (job.source || "other").toLowerCase().trim() === selectedSource;
      if (!sourceMatch) return false;
      if (!query) return true;
      return (
        (job.title || "").toLowerCase().includes(query) ||
        (job.company || "").toLowerCase().includes(query) ||
        (job.location || "").toLowerCase().includes(query)
      );
    });
  }, [scrapedJobs, selectedSource, resultFilterText]);

  useEffect(() => {
    if (selectedIndex >= filteredJobs.length) {
      setSelectedIndex(0);
    }
  }, [filteredJobs.length, selectedIndex]);

  const selectedJob = filteredJobs[selectedIndex] || null;

  const getMatchInfo = (job: ScrapedJob) => {
    const jobKey = `${job.company}-${job.title}-${job.source}`;
    const matchedApp = applications.find(
      (app) =>
        app.company.toLowerCase().trim() === (job.company || "").toLowerCase().trim() &&
        app.role.toLowerCase().trim() === (job.title || "").toLowerCase().trim()
    );
    return {
      jobKey,
      matchedApp,
      isSaved: Boolean(matchedApp || trackedJobIds[jobKey]),
    };
  };

  return (
    <m.div
      className="outly-jobs"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: dur.normal, ease: ease.out }}
    >
      <div className="jobs-shell">
        {/* Top Workspace Header */}
        <header className="jobs-topbar">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--jobs-ink)] m-0">
              Job Search
            </h1>
            {scrapedJobs.length > 0 && !isScraping && (
              <>
                <span className="text-[var(--jobs-border-strong)] select-none">/</span>
                <span className="text-[12.5px] text-[var(--jobs-ink-3)] truncate">
                  {scrapeRole}
                  {scrapeLocation ? ` · ${scrapeLocation}` : ""}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isLimitExceeded && countdownText && (
              <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[6px] border border-[var(--jobs-warn-line)] bg-[var(--jobs-warn-soft)] text-[var(--jobs-warn)] text-[11.5px] font-medium tabular-nums">
                <Lock size={11} />
                Unlocks in {countdownText}
              </span>
            )}

            {scrapedJobs.length > 0 && !isScraping && (
              <>
                <span className="hidden sm:inline-flex items-center h-7 px-2.5 rounded-[6px] border border-[var(--jobs-border)] bg-[var(--jobs-subtle)] text-[var(--jobs-ink-2)] text-[11.5px] font-medium tabular-nums">
                  {filteredJobs.length} {filteredJobs.length === 1 ? "position" : "positions"}
                </span>
                <button
                  type="button"
                  onClick={() => navigate("/tracker")}
                  className="jobs-btn"
                >
                  <Kanban size={13} />
                  <span className="hidden sm:inline">Tracker</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScrapedJobs([]);
                    setSelectedSource("all");
                    setResultFilterText("");
                    setSelectedIndex(0);
                    setMobileShowDetail(false);
                  }}
                  className="jobs-btn jobs-btn-ghost w-8 px-0"
                  title="Clear results"
                  aria-label="Clear results"
                >
                  <X size={14} />
                </button>
              </>
            )}
          </div>
        </header>

        {/* Search & Filter Toolbar */}
        <div className="jobs-searchbar">
          <form onSubmit={handleScrapeJobs} className="jobs-search-form">
            <div className="jobs-input-wrap">
              <Briefcase size={14} className="jobs-input-icon" />
              <input
                type="text"
                required
                aria-label="Target role"
                placeholder="Role or job title (e.g. Backend Engineer)"
                value={scrapeRole}
                onChange={(e) => setScrapeRole(e.target.value)}
                className="jobs-input"
              />
            </div>

            <div className="jobs-input-wrap">
              <MapPin size={14} className="jobs-input-icon" />
              <input
                type="text"
                aria-label="Location"
                placeholder="City or remote (e.g. Bengaluru)"
                value={scrapeLocation}
                onChange={(e) => setScrapeLocation(e.target.value)}
                className="jobs-input"
              />
            </div>

            <button
              type="submit"
              disabled={isScraping}
              className={`jobs-btn h-[34px] px-3.5 ${
                isLimitExceeded ? "jobs-btn-warn" : "jobs-btn-primary"
              }`}
            >
              {isScraping ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  <span>Searching…</span>
                </>
              ) : isLimitExceeded ? (
                <>
                  <Lock size={13} />
                  <span>Limit reached (3/3)</span>
                </>
              ) : (
                <>
                  <Search size={13} />
                  <span>Find positions</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Connected Job Boards Strip */}
        <div className="jobs-portals-bar" aria-label="Supported job boards">
          <span className="hidden sm:inline-block shrink-0 text-[11px] font-medium text-[var(--jobs-ink-3)]">
            Job boards
          </span>
          <span className="hidden sm:inline-block h-3.5 w-px bg-[var(--jobs-border)] shrink-0" />
          <div className="jobs-portals-viewport">
            <div className="jobs-portals-track">
              {[...JOB_BOARDS, ...JOB_BOARDS].map((board, idx) => (
                <div key={`${board.id}-${idx}`} className="jobs-portal-item">
                  <img
                    src={board.logo}
                    alt={board.name}
                    className="w-4 h-4 object-contain rounded-[3px] shrink-0"
                  />
                  <span className="text-[12px] font-medium text-[var(--jobs-ink-2)]">
                    {board.name}
                  </span>
                  <span className="text-[10.5px] text-[var(--jobs-ink-4)]">
                    {board.badge}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Source Filter Subbar (shown when results exist) */}
        {scrapedJobs.length > 0 && !isScraping && (
          <div className="jobs-subbar">
            <div className="jobs-tabs" role="tablist" aria-label="Filter by source">
              <button
                type="button"
                role="tab"
                aria-selected={selectedSource === "all"}
                data-active={selectedSource === "all"}
                onClick={() => setSelectedSource("all")}
                className="jobs-tab"
              >
                <span>All</span>
                <span className="text-[11px] text-[var(--jobs-ink-4)] tabular-nums">
                  {scrapedJobs.length}
                </span>
                {selectedSource === "all" && (
                  <m.div
                    layoutId="jobs-source-tab"
                    className="jobs-tab-indicator"
                    transition={{ duration: 0.16, ease: ease.out }}
                  />
                )}
              </button>

              {sourceCounts.map((src) => {
                const active = selectedSource === src.id;
                const portal = getPortalMeta(src.id);
                return (
                  <button
                    key={src.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-active={active}
                    onClick={() => setSelectedSource(src.id)}
                    className="jobs-tab"
                  >
                    {portal?.logo && (
                      <img
                        src={portal.logo}
                        alt=""
                        className="w-3.5 h-3.5 object-contain rounded-[2px] shrink-0"
                      />
                    )}
                    <span>{src.label}</span>
                    <span className="text-[11px] text-[var(--jobs-ink-4)] tabular-nums">
                      {src.count}
                    </span>
                    {active && (
                      <m.div
                        layoutId="jobs-source-tab"
                        className="jobs-tab-indicator"
                        transition={{ duration: 0.16, ease: ease.out }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="hidden md:flex items-center gap-2 shrink-0">
              <div className="relative flex items-center">
                <Search size={12} className="absolute left-2.5 text-[var(--jobs-ink-4)] pointer-events-none" />
                <input
                  type="text"
                  value={resultFilterText}
                  onChange={(e) => setResultFilterText(e.target.value)}
                  placeholder="Filter results…"
                  className="h-7 w-44 pl-7 pr-6 rounded-[6px] border border-[var(--jobs-border)] bg-[var(--jobs-subtle)] text-[12px] text-[var(--jobs-ink)] placeholder:text-[var(--jobs-ink-4)] focus:outline-none focus:border-[var(--jobs-accent)] focus:bg-white transition-colors"
                />
                {resultFilterText && (
                  <button
                    type="button"
                    onClick={() => setResultFilterText("")}
                    className="absolute right-1.5 text-[var(--jobs-ink-4)] hover:text-[var(--jobs-ink)] cursor-pointer"
                    aria-label="Clear filter"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              {isLiveScrape && (
                <span className="text-[11px] text-[var(--jobs-ink-4)] font-medium">
                  Live index
                </span>
              )}
            </div>
          </div>
        )}

        {/* Main Workspace Body */}
        <div className="jobs-body">
          <AnimatePresence mode="wait">
            {isScraping ? (
              <m.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: dur.fast, ease: ease.out }}
                className="jobs-split"
              >
                <div className="jobs-list-pane">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div
                      key={n}
                      className="px-4 py-3.5 border-b border-[var(--jobs-border)] flex items-start gap-3 animate-pulse"
                    >
                      <div className="w-8 h-8 rounded-[6px] bg-zinc-100 shrink-0" />
                      <div className="flex-1 space-y-2 pt-0.5">
                        <div className="h-3.5 bg-zinc-100 rounded w-3/4" />
                        <div className="h-3 bg-zinc-100 rounded w-1/2" />
                        <div className="h-2.5 bg-zinc-100 rounded w-1/3" />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="jobs-detail-pane items-center justify-center p-8 text-center">
                  <div className="max-w-sm w-full flex flex-col items-center">
                    <JobsEmptyIllustration variant="searching" />
                    <h2 className="text-[14px] font-semibold text-[var(--jobs-ink)] mt-2 m-0">
                      Searching live job boards
                    </h2>
                    <p className="text-[12px] text-[var(--jobs-ink-3)] mt-1 mb-5 m-0">
                      Looking up <span className="font-medium text-[var(--jobs-ink-2)]">{scrapeRole}</span>
                      {scrapeLocation ? ` in ${scrapeLocation}` : ""}
                    </p>

                    <div className="w-full text-left border border-[var(--jobs-border)] rounded-[8px] bg-[var(--jobs-subtle)] divide-y divide-[var(--jobs-border)]">
                      {SEARCH_STAGES.map((stage, idx) => {
                        const done = idx < searchStage;
                        const active = idx === searchStage;
                        return (
                          <div key={stage.label} className="px-3.5 py-2.5 flex items-start gap-2.5">
                            <div className="mt-0.5 shrink-0">
                              {done ? (
                                <Check size={13} className="text-[var(--jobs-accent)]" />
                              ) : active ? (
                                <Loader2 size={13} className="animate-spin text-[var(--jobs-accent)]" />
                              ) : (
                                <div className="w-3 h-3 rounded-full border border-zinc-300 mt-0.5" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p
                                className={`text-[12px] font-medium m-0 ${
                                  active || done ? "text-[var(--jobs-ink)]" : "text-[var(--jobs-ink-4)]"
                                }`}
                              >
                                {stage.label}
                              </p>
                              <p className="text-[11px] text-[var(--jobs-ink-3)] m-0 mt-0.5">
                                {stage.detail}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </m.div>
            ) : scrapedJobs.length === 0 ? (
              <m.div
                key="empty"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: dur.normal, ease: ease.out }}
                className="flex-1 flex flex-col items-center justify-center p-8 text-center"
              >
                <JobsEmptyIllustration variant="idle" />
                <h2 className="text-[14px] font-semibold text-[var(--jobs-ink)] mt-2 m-0">
                  No active job search
                </h2>
                <p className="text-[12px] text-[var(--jobs-ink-3)] mt-1 max-w-sm leading-relaxed m-0">
                  Enter a target role and location above to search live openings across all connected job boards.
                </p>
              </m.div>
            ) : (
              <m.div
                key="results"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: dur.fast, ease: ease.out }}
                className="jobs-split"
              >
                {/* Left Rail: Compact Job List */}
                <div
                  className={`jobs-list-pane ${
                    mobileShowDetail ? "hidden lg:block" : "block"
                  }`}
                >
                  {scrapedJobs.length > 0 && (
                    <div className="md:hidden p-2.5 border-b border-[var(--jobs-border)] bg-[var(--jobs-subtle)]">
                      <div className="relative flex items-center">
                        <Search size={12} className="absolute left-2.5 text-[var(--jobs-ink-4)] pointer-events-none" />
                        <input
                          type="text"
                          value={resultFilterText}
                          onChange={(e) => setResultFilterText(e.target.value)}
                          placeholder="Filter within results…"
                          className="h-8 w-full pl-7 pr-7 rounded-[6px] border border-[var(--jobs-border)] bg-white text-[12.5px] text-[var(--jobs-ink)] placeholder:text-[var(--jobs-ink-4)] focus:outline-none focus:border-[var(--jobs-accent)]"
                        />
                        {resultFilterText && (
                          <button
                            type="button"
                            onClick={() => setResultFilterText("")}
                            className="absolute right-2 text-[var(--jobs-ink-4)] hover:text-[var(--jobs-ink)] cursor-pointer"
                            aria-label="Clear filter"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {filteredJobs.length === 0 ? (
                    <div className="p-8 text-center">
                      <p className="text-[13px] font-medium text-[var(--jobs-ink)] m-0">
                        No matching listings
                      </p>
                      <p className="text-[12px] text-[var(--jobs-ink-3)] mt-1 m-0">
                        Try clearing your source or keyword filter.
                      </p>
                    </div>
                  ) : (
                    filteredJobs.map((job, idx) => {
                      const selected = idx === selectedIndex;
                      const realSalary = getRealSalary(job.salary);
                      const { jobKey, matchedApp, isSaved } = getMatchInfo(job);

                      return (
                        <div
                          key={getJobKey(job, idx)}
                          role="button"
                          tabIndex={0}
                          data-selected={selected}
                          onClick={() => {
                            setSelectedIndex(idx);
                            setMobileShowDetail(true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedIndex(idx);
                              setMobileShowDetail(true);
                            }
                          }}
                          className="jobs-row"
                        >
                          <CompanyLogo company={job.company} source={job.source} size="sm" />

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-[13px] font-semibold text-[var(--jobs-ink)] leading-snug line-clamp-2 m-0">
                                {job.title}
                              </h3>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isSaved && matchedApp) {
                                    handleUntrackJob(matchedApp.id, jobKey);
                                  } else if (!isSaved) {
                                    handleTrackJob(job);
                                  }
                                }}
                                disabled={trackJobMutation.isPending || deleteJobMutation.isPending}
                                title={isSaved ? "Saved in Tracker" : "Save to Tracker"}
                                aria-label={isSaved ? "Remove from Tracker" : "Save to Tracker"}
                                className={`shrink-0 w-7 h-7 rounded-[6px] border flex items-center justify-center transition-colors cursor-pointer ${
                                  isSaved
                                    ? "bg-[var(--jobs-accent-soft)] border-[var(--jobs-accent-line)] text-[var(--jobs-accent)]"
                                    : "bg-white border-[var(--jobs-border)] text-[var(--jobs-ink-4)] hover:text-[var(--jobs-ink)] hover:border-[var(--jobs-border-strong)]"
                                }`}
                              >
                                <Bookmark
                                  size={13}
                                  className={isSaved ? "fill-current" : ""}
                                />
                              </button>
                            </div>

                            <p className="text-[12px] text-[var(--jobs-ink-2)] truncate mt-0.5 m-0">
                              {job.company}
                              {job.location ? ` · ${job.location.split("/")[0].trim()}` : ""}
                            </p>

                            <div className="flex items-center gap-2 mt-1.5 text-[11px] text-[var(--jobs-ink-3)]">
                              <span className="font-medium text-[var(--jobs-ink-3)]">
                                {formatSourceLabel(job.source)}
                              </span>
                              {realSalary && (
                                <>
                                  <span className="text-[var(--jobs-border-strong)]">·</span>
                                  <span className="tabular-nums text-[var(--jobs-ink-2)] font-medium">
                                    {realSalary}
                                  </span>
                                </>
                              )}
                              {job.experience && (
                                <>
                                  <span className="text-[var(--jobs-border-strong)]">·</span>
                                  <span className="truncate">{job.experience}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Right Inspector: Selected Job Details */}
                <div
                  className={`jobs-detail-pane ${
                    mobileShowDetail ? "flex" : "hidden lg:flex"
                  }`}
                >
                  {selectedJob ? (
                    <m.div
                      key={getJobKey(selectedJob, selectedIndex)}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16, ease: ease.out }}
                      className="flex flex-col min-h-full"
                    >
                      {/* Mobile back control */}
                      <div className="lg:hidden px-4 py-2.5 border-b border-[var(--jobs-border)] bg-[var(--jobs-subtle)]">
                        <button
                          type="button"
                          onClick={() => setMobileShowDetail(false)}
                          className="jobs-btn h-7 px-2.5 text-[12px]"
                        >
                          <ArrowLeft size={13} />
                          <span>All results</span>
                        </button>
                      </div>

                      {/* Inspector Header */}
                      <div className="p-4 sm:p-6">
                        <div className="flex items-start gap-3.5">
                          <CompanyLogo
                            company={selectedJob.company}
                            source={selectedJob.source}
                            size="lg"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 text-[12px] text-[var(--jobs-ink-3)]">
                              <span className="font-medium text-[var(--jobs-ink-2)]">
                                {selectedJob.company}
                              </span>
                              <span>·</span>
                              <span>{formatSourceLabel(selectedJob.source)}</span>
                            </div>
                            <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--jobs-ink)] leading-snug mt-0.5 m-0">
                              {selectedJob.title}
                            </h2>
                          </div>
                        </div>

                        {/* Action Bar */}
                        <div className="flex flex-wrap items-center gap-2 mt-5">
                          <a
                            href={selectedJob.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="jobs-btn jobs-btn-primary"
                          >
                            <span>Apply on {formatSourceLabel(selectedJob.source)}</span>
                            <ExternalLink size={12} />
                          </a>

                          <button
                            type="button"
                            onClick={() => handleTailorResume(selectedJob)}
                            className="jobs-btn"
                          >
                            <Sparkles size={13} className="text-[var(--jobs-accent)]" />
                            <span>Tailor resume</span>
                          </button>

                          {(() => {
                            const { jobKey, matchedApp, isSaved } = getMatchInfo(selectedJob);
                            return isSaved ? (
                              <button
                                type="button"
                                onClick={() => {
                                  if (matchedApp) {
                                    handleUntrackJob(matchedApp.id, jobKey);
                                  }
                                }}
                                disabled={deleteJobMutation.isPending}
                                className="jobs-btn jobs-btn-saved group"
                              >
                                <Bookmark size={13} className="fill-current" />
                                <span className="group-hover:hidden">Saved in Tracker</span>
                                <span className="hidden group-hover:inline">Remove</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleTrackJob(selectedJob)}
                                disabled={trackJobMutation.isPending}
                                className="jobs-btn"
                              >
                                <Bookmark size={13} />
                                <span>Save to Tracker</span>
                              </button>
                            );
                          })()}
                        </div>
                      </div>

                      {/* Structured Metadata Grid */}
                      <div className="jobs-meta-grid">
                        <div className="jobs-meta-cell">
                          <p className="text-[11px] font-medium text-[var(--jobs-ink-3)] m-0">
                            Location
                          </p>
                          <p className="text-[12.5px] font-medium text-[var(--jobs-ink)] mt-0.5 truncate m-0">
                            {selectedJob.location || "Not specified"}
                          </p>
                        </div>

                        <div className="jobs-meta-cell">
                          <p className="text-[11px] font-medium text-[var(--jobs-ink-3)] m-0">
                            Experience
                          </p>
                          <p className="text-[12.5px] font-medium text-[var(--jobs-ink)] mt-0.5 truncate m-0">
                            {selectedJob.experience || "Not specified"}
                          </p>
                        </div>

                        <div className="jobs-meta-cell">
                          <p className="text-[11px] font-medium text-[var(--jobs-ink-3)] m-0">
                            Compensation
                          </p>
                          <p className="text-[12.5px] font-medium text-[var(--jobs-ink)] mt-0.5 truncate tabular-nums m-0">
                            {getRealSalary(selectedJob.salary) || "Not disclosed"}
                          </p>
                        </div>

                        <div className="jobs-meta-cell">
                          <p className="text-[11px] font-medium text-[var(--jobs-ink-3)] m-0">
                            Source
                          </p>
                          <p className="text-[12.5px] font-medium text-[var(--jobs-ink)] mt-0.5 truncate m-0">
                            {formatSourceLabel(selectedJob.source)}
                          </p>
                        </div>
                      </div>

                      {/* Role Details */}
                      <div className="p-4 sm:p-6 flex-1 space-y-5">
                        <div>
                          <h3 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--jobs-ink-3)] m-0">
                            Listing Overview
                          </h3>
                          {selectedJob.description ? (
                            <p className="text-[13px] text-[var(--jobs-ink-2)] leading-[1.68] whitespace-pre-wrap mt-2.5 m-0">
                              {selectedJob.description}
                            </p>
                          ) : (
                            <p className="text-[13px] text-[var(--jobs-ink-2)] leading-[1.68] mt-2.5 m-0">
                              Indexed from {formatSourceLabel(selectedJob.source)} for{" "}
                              <span className="font-medium text-[var(--jobs-ink)]">
                                {selectedJob.title}
                              </span>{" "}
                              at{" "}
                              <span className="font-medium text-[var(--jobs-ink)]">
                                {selectedJob.company}
                              </span>
                              . Open the external posting to inspect the full requirements, or send this role directly to Resume Studio to tailor your resume.
                            </p>
                          )}
                        </div>

                        <div className="pt-4 border-t border-[var(--jobs-border)] flex flex-wrap items-center justify-between gap-3">
                          <p className="text-[12px] text-[var(--jobs-ink-3)] m-0">
                            Next step: tailor your resume keywords for {selectedJob.company} or track this application stage.
                          </p>
                          <button
                            type="button"
                            onClick={() => navigate("/ats-score")}
                            className="jobs-btn h-7 px-2.5 text-[12px]"
                          >
                            Check ATS Score
                          </button>
                        </div>
                      </div>
                    </m.div>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                      <JobsEmptyIllustration variant="idle" />
                      <p className="text-[13px] font-medium text-[var(--jobs-ink)] mt-2 m-0">
                        Select a position
                      </p>
                      <p className="text-[12px] text-[var(--jobs-ink-3)] mt-1 m-0">
                        Choose any job from the list to inspect details and tailor your resume.
                      </p>
                    </div>
                  )}
                </div>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Limit Exceeded Modal */}
      <Dialog open={showLimitModal} onOpenChange={setShowLimitModal}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[420px] border-[var(--jobs-border)] bg-white p-6 font-sans text-center rounded-[8px]">
          <DialogHeader className="flex flex-col items-center text-center space-y-2.5">
            <div className="w-10 h-10 rounded-[8px] border border-amber-200 bg-amber-50 flex items-center justify-center text-amber-700">
              <Lock size={18} />
            </div>
            <DialogTitle className="text-[15px] font-semibold text-zinc-950">
              Search Limit Reached (3/3)
            </DialogTitle>
            <DialogDescription className="text-[12.5px] text-zinc-500 leading-relaxed">
              You are limited to 3 job searches per 12 hours.
              {countdownText ? ` Unlocks in ${countdownText}.` : " Please try again later."}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="flex flex-col sm:flex-row gap-2 mt-4 justify-center">
            <button
              type="button"
              onClick={() => setShowLimitModal(false)}
              className="jobs-btn w-full sm:w-auto"
            >
              Close
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </m.div>
  );
}
