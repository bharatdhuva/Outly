import { useEffect, useState, lazy, Suspense } from "react";
import { useNavigate, Navigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { m, useReducedMotion } from "motion/react";
import { api } from "@/lib/api";
import PageSkeleton from "@/components/PageSkeleton";
import { 
  FileCheck, 
  Sparkles, 
  FolderArchive, 
  Search, 
  Briefcase, 
  Mail, 
  Calendar 
} from "lucide-react";

const AtsScore = lazy(() => import("./AtsScore"));
const ResumeTailor = lazy(() => import("./ResumeTailor"));
const ResumeVault = lazy(() => import("./ResumeVault"));
const Applications = lazy(() => import("./Applications"));
const JobSearch = lazy(() => import("./JobSearch"));
const ColdMail = lazy(() => import("./ColdMail"));

interface MobileHubProps {
  category: "resumes" | "jobs" | "tools";
}

const preloadHubTab = (category: MobileHubProps["category"], tabId: string) => {
  const preloaders: Record<string, () => Promise<unknown>> = {
    "resumes:ats": () => import("./AtsScore"),
    "resumes:tailor": () => import("./ResumeTailor"),
    "resumes:vault": () => import("./ResumeVault"),
    "jobs:search": () => import("./JobSearch"),
    "jobs:tracker": () => import("./Applications"),
    "tools:mail": () => import("./ColdMail"),
  };

  void preloaders[`${category}:${tabId}`]?.().catch(() => undefined);
};

export default function MobileHub({ category }: MobileHubProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const shouldReduceMotion = useReducedMotion();
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);

  const { data: apps = [] } = useQuery({
    queryKey: ["applications"],
    queryFn: api.applications.list,
    enabled: category === "jobs",
  });
  const jobsCount = apps.length;

  const tabs = {
    resumes: [
      { id: "ats", label: "ATS Score", shortLabel: "ATS Score", icon: FileCheck },
      { id: "tailor", label: "Tailor Resume", shortLabel: "Tailor", icon: Sparkles },
      { id: "vault", label: "Resume Vault", shortLabel: "Vault", icon: FolderArchive },
    ],
    jobs: [
      { id: "search", label: "Job Search", shortLabel: "Search", icon: Search },
      { id: "tracker", label: "Job Tracker", shortLabel: "Tracker", icon: Briefcase },
    ],
    tools: [
      { id: "mail", label: "Cold Mail", shortLabel: "Cold Mail", icon: Mail },
    ],
  }[category];

  const tabParam = searchParams.get("tab");

  const [activeTab, setActiveTab] = useState(() => {
    const matched = tabs.find((t) => t.id === tabParam);
    return matched ? matched.id : tabs[0].id;
  });
  const activeTabIndex = Math.max(0, tabs.findIndex((tab) => tab.id === activeTab));

  // Sync active tab on URL search param or category changes
  useEffect(() => {
    const matched = tabs.find((t) => t.id === tabParam);
    setActiveTab(matched ? matched.id : tabs[0].id);
  }, [category, tabParam]);

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId);
    navigate(`/${category}?tab=${tabId}`, { replace: true });
  };

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Set page title
  useEffect(() => {
    const activeLabel = tabs.find(t => t.id === activeTab)?.label || "Hub";
    document.title = `Outly - ${activeLabel}`;
  }, [activeTab, tabs]);

  // Handle redirects to desktop versions
  if (!isMobile) {
    const redirects = {
      resumes: "/resume-vault",
      jobs: "/applications",
      tools: "/cold-mail",
    };
    return <Navigate to={redirects[category]} replace />;
  }

  return (
    <div className="flex-1 min-h-0 w-full flex flex-col font-sans text-[#09090b] text-left bg-white">
      {/* Fixed Underline Mobile Sub-Navigation pinned directly beneath h-16 header */}
      {tabs.length > 1 && (
        <>
          <div className="h-[43px] w-full shrink-0" aria-hidden="true" />
          <div className="fixed top-16 left-0 right-0 z-40 bg-white border-b border-[#e4e4e7] px-3 select-none">
            <div className="w-full max-w-lg mx-auto">
              <div
                className={`grid h-[42px] ${
                  tabs.length === 3 ? "grid-cols-3" : "grid-cols-2"
                }`}
                role="tablist"
              >
                {tabs.map((tab) => {
                  const isActive = activeTab === tab.id;
                  const showBadge = category === "jobs" && tab.id === "tracker" && jobsCount > 0;
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleTabChange(tab.id)}
                      onPointerEnter={() => preloadHubTab(category, tab.id)}
                      onPointerDown={() => preloadHubTab(category, tab.id)}
                      className={`relative h-full px-2 text-[12.5px] font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer outline-none select-none ${
                        isActive
                          ? "text-[#09090b] font-semibold"
                          : "text-zinc-500 hover:text-[#09090b]"
                      }`}
                    >
                      {Icon && (
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 transition-colors duration-150 ${
                            isActive ? "text-[#0f766e]" : "text-zinc-400"
                          }`}
                        />
                      )}
                      <span className="truncate">
                        <span className="hidden sm:inline">{tab.label}</span>
                        <span className="sm:hidden">{tab.shortLabel || tab.label}</span>
                      </span>
                      {showBadge && (
                        <span className="inline-flex h-4 min-w-4 px-1 items-center justify-center rounded-[4px] bg-[#f0fdfa] border border-[#ccfbf1] text-[10px] font-semibold text-[#0f766e] tabular-nums leading-none">
                          {jobsCount}
                        </span>
                      )}
                      {isActive && (
                        <m.div
                          layoutId={`mobile-hub-tab-${category}`}
                          className="absolute left-3 right-3 bottom-0 h-[2px] bg-[#0f766e] rounded-t-[2px]"
                          transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.16, ease: "easeOut" }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Content area */}
      <div className="flex-1 w-full min-h-0 max-w-full overflow-x-clip">
        <Suspense fallback={<PageSkeleton />}>
          <m.div
            key={`${category}-${activeTab}`}
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.16, ease: "easeOut" }}
            className="mobile-hub-content w-full h-full"
          >
            {category === "resumes" && activeTab === "ats" && <AtsScore />}
            {category === "resumes" && activeTab === "tailor" && <ResumeTailor />}
            {category === "resumes" && activeTab === "vault" && <ResumeVault />}

            {category === "jobs" && activeTab === "tracker" && <Applications />}
            {category === "jobs" && activeTab === "search" && <JobSearch />}

            {category === "tools" && activeTab === "mail" && <ColdMail />}
          </m.div>
        </Suspense>
      </div>
    </div>
  );
}

