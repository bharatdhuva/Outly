const rawEnvUrl = (import.meta.env.VITE_API_URL || "").trim();
// Never use legacy onrender.com backend; route directly to unified Vercel /api
export const API_BASE = (rawEnvUrl && !rawEnvUrl.includes("onrender.com")) ? rawEnvUrl : "/api";

export async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem("outly_token");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...Object.fromEntries(new Headers(options?.headers)),
  };
  
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });
  if (!res.ok) {
    let errorMsg = res.statusText || `Request failed (${res.status})`;
    let errorData: any = null;
    try {
      const text = await res.text();
      // Guard against Cloudflare challenge pages, timeouts, or raw HTML error responses
      if (text.includes("Gateway time-out") || text.includes("Error code 504") || res.status === 504) {
        errorMsg = "Server response timed out (Cloudflare 504). The AI model took too long to reply. Please retry in a moment.";
      } else if (text.includes("<!DOCTYPE") || text.includes("<html") || text.includes("challenges.cloudflare.com")) {
        errorMsg = "Network security check (Cloudflare) intercepted the request. Please refresh the page.";
      } else {
        try {
          const json = JSON.parse(text);
          errorData = json;
          if (json && (json.error || json.message || json.detail)) {
            errorMsg = json.error || json.message || (typeof json.detail === "string" ? json.detail : JSON.stringify(json.detail));
          } else if (text) {
            errorMsg = text;
          }
        } catch {
          if (text) errorMsg = text;
        }
      }
    } catch {
      // fallback to statusText
    }
    const err = new Error(errorMsg) as Error & { data?: any; status?: number };
    err.status = res.status;
    if (errorData) err.data = errorData;
    
    // Trigger the limit modal ONLY if a legitimate JSON 403 response with a LIMIT_ code is returned
    if (res.status === 403 && errorData?.code?.startsWith("LIMIT_")) {
      const event = new CustomEvent("outly_limit_exceeded", {
        detail: {
          code: errorData.code,
          message: errorData.message || errorMsg,
          unlockAt: errorData.unlockAt,
        }
      });
      window.dispatchEvent(event);
    }

    // Trigger Demo Conversion / Expiry Modal on demo errors
    if (
      (res.status === 403 && (errorData?.code === "DEMO_LIMIT_REACHED" || errorData?.code === "DEMO_ALREADY_USED")) ||
      (res.status === 401 && errorData?.code === "DEMO_EXPIRED")
    ) {
      if (errorData?.code === "DEMO_EXPIRED") {
        localStorage.removeItem("outly_token");
        localStorage.removeItem("outly_is_demo");
      }
      const event = new CustomEvent("outly_demo_modal", {
        detail: {
          code: errorData.code,
          message: errorData.message || errorMsg,
          isExpired: errorData.code === "DEMO_EXPIRED",
        }
      });
      window.dispatchEvent(event);
    }
    
    throw err;
  }
  return res.json();
}

export const api = {
  auth: {
    ping: () =>
      fetchApi<{ status: string }>("/auth/ping").catch(() => ({ status: "error" })),
    demo: () =>
      fetchApi<{ token: string; user: UserProfile }>("/auth/demo", {
        method: "POST",
      }),
    signup: (email: string, password: string, fullName?: string) =>
      fetchApi<{ token: string; user: UserProfile }>("/auth/signup", {
        method: "POST",
        body: JSON.stringify({ email, password, fullName }),
      }),
    login: (email: string, password: string) =>
      fetchApi<{ token: string; user: UserProfile }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }),
    googleLogin: (accessToken: string) =>
      fetchApi<{ token: string; user: UserProfile }>("/auth/google", {
        method: "POST",
        body: JSON.stringify({ access_token: accessToken }),
      }),
    me: () =>
      fetchApi<{ user: UserProfile }>("/auth/me"),
    upgrade: (plan: "free" | "pro") =>
      fetchApi<{ token: string; user: UserProfile; message: string }>("/auth/upgrade", {
        method: "POST",
        body: JSON.stringify({ plan }),
      }),
    logout: () => {
      localStorage.removeItem("outly_token");
      localStorage.removeItem("outly_premium_user");
      localStorage.removeItem("outly_is_demo");
      localStorage.removeItem("outly_demo_expires_at");
      localStorage.removeItem("outly_user_role");
      localStorage.removeItem("outly_user_name");
      localStorage.removeItem("outly_user_avatar");
      localStorage.removeItem("outly_user_email");
      localStorage.removeItem("outly_user_session");
    }
  },

  dashboard: {
    stats: () => fetchApi<{
      mailsSent: number;
      replies: number;
      mailsToday: number;
      replyRate: number;
      maxEmailsPerDay: number;
      savedCount?: number;
      appliedCount?: number;
      interviewCount?: number;
      offerCount?: number;
      rejectedCount?: number;
    }>("/dashboard/stats"),
    activity: () => fetchApi<Array<{ type: string; message: string; createdAt: string }>>("/dashboard/activity"),
    queueStatus: () =>
      fetchApi<{ mailPending: number; applyPending: number; mailProcessing: boolean; applyProcessing: boolean }>(
        "/dashboard/queue-status"
      ),
    systemStatus: () =>
      fetchApi<{
        redis: boolean;
        gmail: boolean;
      }>(
        "/dashboard/system-status"
      ),
  },
  coldmail: {
    companies: () => fetchApi<Company[]>("/coldmail/companies", { cache: "no-store" }),
    uploadCsv: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      const token = localStorage.getItem("outly_token");
      const headers: Record<string, string> = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      return fetch(`${API_BASE}/coldmail/upload-csv`, {
        method: "POST",
        headers,
        body: form,
        credentials: "include",
      }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.statusText))));
    },
    scrape: (id: string) => fetchApi(`/coldmail/scrape/${id}`, { method: "POST" }),
    scrapeAll: () => fetchApi<{ scraped: number }>("/coldmail/scrape-all", { method: "POST" }),
    generate: (id: string, provider: "gemini" | "grok" | "openrouter" = "gemini", model: string = "gemini-2.5-flash") =>
      fetchApi<{ subject: string; body: string }>(`/coldmail/generate/${id}`, {
        method: "POST",
        body: JSON.stringify({ provider, model }),
      }),
    generateAll: (provider: "gemini" | "grok" | "openrouter" = "gemini", model: string = "gemini-2.5-flash") =>
      fetchApi<{ generated: number }>("/coldmail/generate-all", {
        method: "POST",
        body: JSON.stringify({ provider, model }),
      }),
    update: (id: string, data: Partial<Company>) =>
      fetchApi(`/coldmail/companies/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    approve: (id: string) => fetchApi(`/coldmail/approve/${id}`, { method: "POST" }),
    approveAll: () => fetchApi<{ approved: number }>("/coldmail/approve-all", { method: "POST" }),
    sendApproved: () => fetchApi<{
      sent: number;
      failed: number;
      skipped: number;
      remainingApproved: number;
    }>("/coldmail/send-approved", { method: "POST" }),
    createGmailDraft: (id: string) => fetchApi<{ ok: boolean }>(`/coldmail/create-gmail-draft/${id}`, { method: "POST" }),
    create: (data: Omit<Company, "id" | "status" | "createdAt" | "scraped_context" | "generated_subject" | "generated_mail" | "personalization_hook" | "sent_at" | "reply_detected_at" | "followup_status" | "followup_sent_at">) =>
      fetchApi<Company>("/coldmail/companies", { method: "POST", body: JSON.stringify(data) }),
    delete: (id: string) => fetchApi(`/coldmail/companies/${id}`, { method: "DELETE" }),
    skip: (id: string) => fetchApi(`/coldmail/skip/${id}`, { method: "POST" }),
  },
  settings: {
    get: () => fetchApi<AppSettings>("/settings"),
    set: (key: string, value: string) =>
      fetchApi("/settings", { method: "POST", body: JSON.stringify({ key, value }) }),
    update: (settings: Partial<AppSettings>) =>
      fetchApi("/settings", { method: "PUT", body: JSON.stringify({ settings }) }),
    testResume: () => fetchApi<{ ok: boolean }>("/settings/test-resume", { method: "POST" }),
  },
  logs: {
    recent: (filter?: string, search?: string) =>
      fetchApi<LogEntry[]>(`/logs/recent?filter=${filter ?? "all"}&search=${search ?? ""}`),
  },
  ats: {
    score: async (resume: string, jd: string) => {
      try {
        return await fetchApi<EvaluationResult>("/ats/score", {
          method: "POST",
          body: JSON.stringify({ resume, jd }),
        });
      } catch (err: any) {
        // If /api/ats/score encountered a firewall interception or 403 (NOT limit exceeded), retry directly via browser at /python-ats/api/ats/score
        if ((err?.status === 403 && err?.data?.code !== "LIMIT_ATS_EXCEEDED") || err?.message?.includes("firewall") || err?.message?.includes("Cloudflare")) {
          try {
            const token = localStorage.getItem("outly_token");
            const res = await fetch("/python-ats/api/ats/score", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({ resume, jd }),
              credentials: "include",
            });
            if (res.ok) {
              const data = await res.json();
              return data as EvaluationResult;
            }
          } catch {}
        }
        throw err;
      }
    },
    tailor: (resume: string, jd: string) =>
      fetchApi<{
        tailoredResume: string;
        matchedKeywords: string[];
        matchCount?: number;
        missingKeywords: string[] | {
          hard_skills: string[];
          soft_skills: string[];
          tools_technologies: string[];
        };
        sources: Array<{ title: string; url: string; domain: string }>;
        sections?: {
          summary?: string;
          skills?: string[];
          experienceBullets?: string[];
          projects?: string[];
        };
        modificationsSummary?: string[];
      }>("/ats/tailor", {
        method: "POST",
        body: JSON.stringify({ resume, jd }),
      }),
    getLimitStatus: () =>
      fetchApi<{
        plan: string;
        used: number;
        limit: number | null;
        isLimitExceeded: boolean;
        unlockAt: string | null;
      }>("/ats/limit-status"),
    match: (resume: string, jd: string) =>
      fetchApi<JdMatchResult>("/ats/match", {
        method: "POST",
        body: JSON.stringify({ resume, jd }),
      }),
    parseFile: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      const token = localStorage.getItem("outly_token");
      const headers: Record<string, string> = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      const r = await fetch(`${API_BASE}/ats/parse-file`, {
        method: "POST",
        headers,
        body: form,
        credentials: "include",
      });
      if (!r.ok) {
        let errorMsg = r.statusText || `Request failed (${r.status})`;
        let errorData: any = null;
        try {
          const text = await r.text();
          if (text.includes("<!DOCTYPE") || text.includes("<html") || text.includes("challenges.cloudflare.com")) {
            errorMsg = "File upload intercepted by network firewall (Cloudflare). Please retry or paste your text.";
          } else {
            try {
              const json = JSON.parse(text);
              errorData = json;
              if (json && (json.error || json.message)) {
                errorMsg = json.error || json.message;
              } else if (text) {
                errorMsg = text;
              }
            } catch {
              if (text) errorMsg = text;
            }
          }
        } catch {}

        if (r.status === 403 && errorData?.code?.startsWith("LIMIT_")) {
          window.dispatchEvent(
            new CustomEvent("outly_limit_exceeded", {
              detail: {
                code: errorData?.code || "LIMIT_ATS_EXCEEDED",
                message: errorData?.message || errorMsg,
                unlockAt: errorData?.unlockAt,
              },
            })
          );
        }

        const err = new Error(errorMsg) as Error & { data?: any; status?: number };
        err.status = r.status;
        if (errorData) err.data = errorData;
        throw err;
      }
      return r.json() as Promise<{ filename: string; content: string }>;
    },
  },
  applications: {
    list: () => fetchApi<TrackerApplication[]>("/applications"),
    create: (data: Omit<TrackerApplication, "id" | "createdAt" | "updatedAt">) =>
      fetchApi<{ success: boolean; id: string }>("/applications", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<Omit<TrackerApplication, "id" | "createdAt">>) =>
      fetchApi<{ success: boolean }>(`/applications/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      fetchApi<{ success: boolean }>(`/applications/${id}`, {
        method: "DELETE",
      }),
  },

  tracker: {
    list: () => fetchApi<TrackerApplication[]>("/applications"),
    create: (data: Omit<TrackerApplication, "id" | "createdAt" | "updatedAt">) =>
      fetchApi<{ success: boolean; id: string }>("/applications", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<Omit<TrackerApplication, "id" | "createdAt">>) =>
      fetchApi<{ success: boolean }>(`/applications/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      fetchApi<{ success: boolean }>(`/applications/${id}`, {
        method: "DELETE",
      }),
  },

  resume: {
    list: () => fetchApi<ResumeVaultItem[]>("/resume"),
    create: (data: { filename: string; label: string; content?: string; is_default?: boolean }) =>
      fetchApi<{ success: boolean; id: string }>("/resume", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    upload: (file: File, label: string) => {
      const form = new FormData();
      form.append("file", file);
      form.append("label", label);
      const token = localStorage.getItem("outly_token");
      const headers: Record<string, string> = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      return fetch(`${API_BASE}/resume/upload`, {
        method: "POST",
        headers,
        body: form,
        credentials: "include",
      }).then((r) => {
        if (!r.ok) {
          return r.text().then((text) => { throw new Error(text || r.statusText); });
        }
        return r.json() as Promise<ResumeVaultItem>;
      });
    },
    getFileUrl: (id: string) => `${API_BASE}/resume/${id}/file`,
    setDefault: (id: string) =>
      fetchApi<{ success: boolean }>(`/resume/${id}/default`, {
        method: "POST",
      }),
    update: (id: string, data: { label: string }) =>
      fetchApi<ResumeVaultItem>(`/resume/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      fetchApi<{ success: boolean }>(`/resume/${id}`, {
        method: "DELETE",
      }),
  },

  resumes: {
    list: () => fetchApi<ResumeVaultItem[]>("/resume"),
  },
  analytics: {
    get: () =>
      fetchApi<{
        summary: {
          totalSent: number;
          totalReplies: number;
          pending: number;
          approved: number;
          replyRate: number;
          avgReplyDelayHours: number;
        };
        openRateByCompany: Array<{ company: string; sent: number; opened: number; replied: number }>;
        responseRateByEmailType: Array<{ type: string; sent: number; replies: number }>;
        bestSubjectLines: Array<{ subject: string; openRate: number; replyRate: number }>;
        heatmap: Array<{ day: string; hour: string; score: number }>;
      }>("/analytics"),
  },
  scraper: {
    jobs: (role: string, location: string, experience: string) =>
      fetchApi<{
        isLive: boolean;
        jobs: Array<{
          id: string;
          title: string;
          company: string;
          location: string;
          source: string;
          url: string;
          experience: string;
          salary: string;
        }>;
      }>("/scraper/jobs", {
        method: "POST",
        body: JSON.stringify({ role, location, experience }),
      }),
  },
  payment: {
    createOrder: (amount: number, currency: string = "INR") =>
      fetchApi<{ order_id: string; amount: number; currency: string; key_id?: string }>("/create-order", {
        method: "POST",
        body: JSON.stringify({ amount, currency }),
      }),
    verifyPayment: (data: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) =>
      fetchApi<{ success: boolean; message: string; token?: string }>("/verify-payment", {
        method: "POST",
        body: JSON.stringify(data),
      }),
  }
};


export interface UserProfile {
  id: string;
  email: string;
  fullName?: string;
  profilePic?: string;
  plan: "free" | "pro";
  role?: "user" | "demo";
  isDemo?: boolean;
  demoExpiresAt?: string;
  createdAt: string;
}

export interface ResumeVaultItem {
  id: string;
  filename: string;
  label: string;
  content: string | null;
  is_default: number;
  cloudinaryUrl?: string;
  created_at: string;
}

export interface TrackerApplication {
  id: string;
  company: string;
  role: string;
  jd_url: string | null;
  stage: 'saved' | 'applied' | 'interview' | 'offer' | 'rejected';
  resume_version_used: string | null;
  notes: string | null;
  email_history: string;
  createdAt: string;
  updatedAt: string;
}

export interface Company {
  id: string;
  company_name: string;
  role: string;
  hr_email: string;
  linkedin_url: string | null;
  website_url: string | null;
  target_person_name: string | null;
  target_person_role: string | null;
  key_skills: string | null;
  experience_level: string | null;
  sender_name: string | null;
  sender_location: string | null;
  status: string;
  scraped_context: string | null;
  generated_subject: string | null;
  generated_mail: string | null;
  personalization_hook: string | null;
  sent_at: string | null;
  reply_detected_at: string | null;
  followup_status: string | null;
  followup_sent_at: string | null;
  created_at: string;
}

export interface Job {
  id: string;
  job_title: string;
  company: string;
  location: string;
  job_url: string;
  job_description?: string;
  easy_apply: number;
  status: string;
  applied_at: string | null;
  tailored_resume_summary: string | null;
  created_at: string;
}

export interface Post {
  id: string;
  content: string;
  news_sources: string | null;
  status: string;
  posted_at: string | null;
  linkedin_post_url: string | null;
  created_at: string;
}

export interface NewsItem {
  title: string;
  url: string;
  source: string;
}

export interface LogEntry {
  time: string;
  level: string;
  source: string;
  message: string;
}

export interface AppSettings {
  full_name: string;
  target_roles: string;
  target_cities: string;
  skills: string;
  experience: string;
  phone: string;
  resume_drive_file_id: string;
  max_emails_per_day: string;
  daily_summary_time: string;
  sender_email: string;
  gmailConfigured: boolean;
}

export interface EvaluationResult {
  score: number;
  analysis_source?: "python_gemini" | "python_only" | "validation" | "heuristic_ai" | "heuristic_only" | "heuristic";
  analysis_notice?: string | null;
  llm_analysis?: {
    strengths?: string[];
    weaknesses?: string[];
    rewrite_suggestions?: Array<{ section: string; current?: string; suggested: string; rationale: string }>;
  } | null;
  breakdown?: {
    skills_match: number;
    experience_match: number;
    formatting_readability: number;
    impact_metrics: number;
  };
  matched_keywords: string[];
  missing_keywords: string[] | {
    hard_skills: string[];
    soft_skills: string[];
    tools_technologies: string[];
  };
  experience_analysis?: {
    seniority_match: "Good" | "Fair" | "Poor";
    comments: string;
  };
  formatting_issues?: string[];
  suggestions: string[];
  warnings?: string[];
  isValidResume?: boolean;
  error?: string | null;
}

export interface JdMatchResult {
  matchScore: number;
  match_score: number;
  embeddingSimilarity: number;
  matchedSkills: string[];
  matched_skills: string[];
  missingSkills: string[];
  missing_must_have: string[];
  missing_nice_to_have: string[];
  recommendations: string[];
  summary: string;
  explanation: string;
  breakdown: {
    technicalSkillsScore: number;
    experienceAlignmentScore: number;
    roleReadinessScore: number;
  };
  section_similarity: {
    summary: number;
    skills: number;
    experience: number;
    overall: number;
  };
  embedding_provider: string;
  error?: string | null;
}
