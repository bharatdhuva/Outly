import { useState, useEffect, useCallback, FormEvent, useMemo } from "react";
import {
  Shield,
  RefreshCw,
  LogOut,
  Users,
  Eye,
  FileText,
  Briefcase,
  Mail,
  Activity,
  Globe,
  Search,
  Lock,
  ExternalLink,
} from "lucide-react";
import { API_BASE } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type AdminTab =
  | "audit"
  | "visitors"
  | "ip_usage"
  | "users"
  | "resumes"
  | "applications"
  | "companies"
  | "activities";

interface AdminOverview {
  counts: {
    totalVisits: number;
    uniqueVisitorIps: number;
    totalDemoSessions: number;
    activeDemoUsers: number;
    totalUsers: number;
    totalResumes: number;
    totalApplications: number;
    totalCompanies: number;
    totalAtsChecks: number;
    totalTailors: number;
    totalAuditLogs?: number;
  };
  recentVisits: any[];
  recentIpUsage: any[];
  recentUsers: any[];
  recentResumes: any[];
  recentApplications: any[];
  recentCompanies: any[];
  recentActivities: any[];
  recentAuditLogs?: any[];
}

const ADMIN_TOKEN_KEY = "outly_admin_token";

function formatDate(val?: string) {
  if (!val) return "—";
  try {
    return new Date(val).toLocaleString();
  } catch {
    return val;
  }
}

function userLabel(u: any) {
  if (!u) return "Anonymous";
  if (typeof u === "string") return u;
  const tag = u.isDemo ? " (Demo)" : "";
  return `${u.fullName || u.email || "User"}${tag}${u.email ? ` · ${u.email}` : ""}`;
}

export default function AdminPage() {
  const [token, setToken] = useState<string>(() => sessionStorage.getItem(ADMIN_TOKEN_KEY) || "");
  const [adminId, setAdminId] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [activeTab, setActiveTab] = useState<AdminTab>("audit");
  const [search, setSearch] = useState("");

  const [previewModal, setPreviewModal] = useState<{ title: string; body: string } | null>(null);
  const [userDetailModal, setUserDetailModal] = useState<{ loading: boolean; data: any | null; error?: string } | null>(null);

  const inspectUser = async (userId: string) => {
    if (!userId || !token) return;
    setUserDetailModal({ loading: true, data: null });
    try {
      const res = await fetch(`${API_BASE}/admin/user/${encodeURIComponent(userId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`Failed (${res.status})`);
      const json = await res.json();
      setUserDetailModal({ loading: false, data: json });
    } catch (err: any) {
      setUserDetailModal({ loading: false, data: null, error: err?.message || "Failed to load user details." });
    }
  };

  const fetchOverview = useCallback(async (authToken: string) => {
    if (!authToken) return;
    setLoading(true);
    setLoadError("");
    try {
      const res = await fetch(`${API_BASE}/admin/overview?limit=120`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401 || res.status === 403) {
        sessionStorage.removeItem(ADMIN_TOKEN_KEY);
        setToken("");
        setData(null);
        setLoadError("Session expired. Please sign in again.");
        return;
      }
      if (!res.ok) {
        throw new Error(`Failed (${res.status})`);
      }
      const json = (await res.json()) as AdminOverview;
      setData(json);
    } catch (err: any) {
      setLoadError(err?.message || "Failed to load admin overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      fetchOverview(token);
    }
  }, [token, fetchOverview]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError("");
    setIsLoggingIn(true);
    try {
      const res = await fetch(`${API_BASE}/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: adminId.trim(), password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setLoginError(json?.error || "Invalid credentials.");
        return;
      }
      sessionStorage.setItem(ADMIN_TOKEN_KEY, json.token);
      setToken(json.token);
      setPassword("");
    } catch {
      setLoginError("Could not reach server.");
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    setToken("");
    setData(null);
  };

  const q = search.trim().toLowerCase();
  const matches = useCallback(
    (obj: any) => {
      if (!q) return true;
      return JSON.stringify(obj).toLowerCase().includes(q);
    },
    [q]
  );

  const filtered = useMemo(() => {
    if (!data) return null;
    return {
      audit: (data.recentAuditLogs || []).filter(matches),
      visitors: data.recentVisits.filter(matches),
      ip_usage: data.recentIpUsage.filter(matches),
      users: data.recentUsers.filter(matches),
      resumes: data.recentResumes.filter(matches),
      applications: data.recentApplications.filter(matches),
      companies: data.recentCompanies.filter(matches),
      activities: data.recentActivities.filter(matches),
    };
  }, [data, matches]);

  if (!token) {
    return (
      <div className="min-h-screen bg-[#f7f7f5] flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-neutral-900 text-white flex items-center justify-center">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-neutral-900">Outly Admin</h1>
              <p className="text-xs text-neutral-500">Read-only owner console</p>
            </div>
          </div>

          {loginError && (
            <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {loginError}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-neutral-700">Admin ID</label>
            <input
              type="text"
              value={adminId}
              onChange={(e) => setAdminId(e.target.value)}
              placeholder="Enter admin ID"
              required
              className="w-full h-10 px-3 rounded-lg border border-neutral-300 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-neutral-700">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              required
              className="w-full h-10 px-3 rounded-lg border border-neutral-300 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
            />
          </div>

          <button
            type="submit"
            disabled={isLoggingIn}
            className="w-full h-10 rounded-lg bg-neutral-900 text-white text-sm font-medium hover:bg-neutral-800 disabled:opacity-50"
          >
            {isLoggingIn ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    );
  }

  const tabs: { id: AdminTab; label: string; count?: number }[] = [
    { id: "audit", label: "All Audit Logs", count: filtered?.audit.length },
    { id: "visitors", label: "Visitors", count: filtered?.visitors.length },
    { id: "ip_usage", label: "Try Demo & IP Usage", count: filtered?.ip_usage.length },
    { id: "users", label: "Users & Signups", count: filtered?.users.length },
    { id: "resumes", label: "Resumes", count: filtered?.resumes.length },
    { id: "applications", label: "Jobs / Tracker", count: filtered?.applications.length },
    { id: "companies", label: "Cold Mails", count: filtered?.companies.length },
    { id: "activities", label: "Activity & Checks", count: filtered?.activities.length },
  ];

  return (
    <div className="min-h-screen bg-[#f7f7f5] text-neutral-900">
      <header className="bg-white border-b border-neutral-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-emerald-700" />
            <span className="font-semibold text-sm sm:text-base">Outly Admin (View Only)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => fetchOverview(token)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-neutral-300 bg-white text-xs font-medium hover:bg-neutral-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {loadError && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            {loadError}
          </div>
        )}

        {/* Summary Cards */}
        {data && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <StatCard icon={<Eye className="h-4 w-4" />} label="Page Visits" value={data.counts.totalVisits} sub={`${data.counts.uniqueVisitorIps} unique IPs`} />
            <StatCard icon={<Globe className="h-4 w-4" />} label="Demo Sessions" value={data.counts.totalDemoSessions} sub={`${data.counts.activeDemoUsers} active now`} />
            <StatCard icon={<Users className="h-4 w-4" />} label="Signed-up Users" value={data.counts.totalUsers} sub={`${data.counts.totalAtsChecks} ATS checks`} />
            <StatCard icon={<FileText className="h-4 w-4" />} label="Uploaded Resumes" value={data.counts.totalResumes} sub={`${data.counts.totalTailors} tailors`} />
            <StatCard icon={<Briefcase className="h-4 w-4" />} label="Jobs & Cold Mails" value={data.counts.totalApplications} sub={`${data.counts.totalCompanies} companies`} />
          </div>
        )}

        {/* Search + Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  activeTab === t.id
                    ? "bg-neutral-900 text-white"
                    : "bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50"
                }`}
              >
                {t.label}
                {typeof t.count === "number" ? ` (${t.count})` : ""}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by IP, email, company..."
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-neutral-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-neutral-900"
            />
          </div>
        </div>

        {/* Table Area */}
        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            {activeTab === "audit" && (
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600">
                  <tr>
                    <th className="p-3">Time</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Action</th>
                    <th className="p-3">Summary</th>
                    <th className="p-3">IP</th>
                    <th className="p-3">User</th>
                    <th className="p-3">File / Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filtered?.audit.map((a) => (
                    <tr key={a._id} className="hover:bg-neutral-50">
                      <td className="p-3 whitespace-nowrap">{formatDate(a.createdAt)}</td>
                      <td className="p-3 uppercase font-medium text-[11px]">{a.category}</td>
                      <td className="p-3 font-mono">{a.action}</td>
                      <td className="p-3">{a.summary}</td>
                      <td className="p-3 font-mono">{a.ip || "—"}</td>
                      <td className="p-3">
                        {a.userId ? (
                          <button
                            onClick={() => inspectUser(String(a.userId))}
                            className="text-left text-emerald-700 hover:underline font-medium"
                          >
                            {a.userName || a.userEmail || String(a.userId)}
                            {a.isDemo ? " (Demo)" : ""}
                          </button>
                        ) : (
                          a.userEmail || "—"
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap space-x-2">
                        {a.cloudinaryUrl && (
                          <a
                            href={a.cloudinaryUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-blue-700 hover:underline font-medium"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Cloudinary
                          </a>
                        )}
                        {a.details && (
                          <button
                            onClick={() =>
                              setPreviewModal({
                                title: `${a.action} — ${a.userEmail || a.ip}`,
                                body: JSON.stringify(a.details, null, 2),
                              })
                            }
                            className="text-neutral-700 hover:underline font-medium"
                          >
                            Details
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === "visitors" && (
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600">
                  <tr>
                    <th className="p-3">Time</th>
                    <th className="p-3">IP</th>
                    <th className="p-3">Path</th>
                    <th className="p-3">Location</th>
                    <th className="p-3">Referrer</th>
                    <th className="p-3">User</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filtered?.visitors.map((v) => (
                    <tr key={v._id} className="hover:bg-neutral-50">
                      <td className="p-3 whitespace-nowrap">{formatDate(v.createdAt)}</td>
                      <td className="p-3 font-mono">{v.ip}</td>
                      <td className="p-3 font-medium">{v.path}</td>
                      <td className="p-3">{[v.city, v.country].filter(Boolean).join(", ") || "—"}</td>
                      <td className="p-3 max-w-[200px] truncate" title={v.referrer}>{v.referrer || "Direct"}</td>
                      <td className="p-3">{userLabel(v.userId)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === "ip_usage" && (
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600">
                  <tr>
                    <th className="p-3">Time</th>
                    <th className="p-3">IP</th>
                    <th className="p-3">Scope</th>
                    <th className="p-3">Feature</th>
                    <th className="p-3">User</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filtered?.ip_usage.map((u) => (
                    <tr key={u._id} className="hover:bg-neutral-50">
                      <td className="p-3 whitespace-nowrap">{formatDate(u.createdAt)}</td>
                      <td className="p-3 font-mono">{u.ip}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${u.scope === "demo" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                          {u.scope}
                        </span>
                      </td>
                      <td className="p-3 font-mono">{u.feature}</td>
                      <td className="p-3">{userLabel(u.userId)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === "users" && (
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600">
                  <tr>
                    <th className="p-3">Joined</th>
                    <th className="p-3">Name</th>
                    <th className="p-3">Email</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Plan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filtered?.users.map((u) => (
                    <tr key={u._id} className="hover:bg-neutral-50">
                      <td className="p-3 whitespace-nowrap">{formatDate(u.createdAt)}</td>
                      <td className="p-3 font-medium">
                        <button
                          onClick={() => inspectUser(u._id)}
                          className="text-emerald-700 hover:underline font-medium text-left"
                        >
                          {u.fullName || u.email || "Inspect User"}
                        </button>
                      </td>
                      <td className="p-3">{u.email}</td>
                      <td className="p-3">{u.isDemo ? "Demo" : "Account"}</td>
                      <td className="p-3 uppercase">{u.plan || "free"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === "resumes" && (
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600">
                  <tr>
                    <th className="p-3">Uploaded</th>
                    <th className="p-3">Filename</th>
                    <th className="p-3">Label</th>
                    <th className="p-3">Owner</th>
                    <th className="p-3">Content</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filtered?.resumes.map((r) => (
                    <tr key={r._id} className="hover:bg-neutral-50">
                      <td className="p-3 whitespace-nowrap">{formatDate(r.createdAt)}</td>
                      <td className="p-3 font-medium">{r.filename}</td>
                      <td className="p-3">{r.label}</td>
                      <td className="p-3">{userLabel(r.userId)}</td>
                      <td className="p-3 space-x-3 whitespace-nowrap">
                        <button
                          onClick={() =>
                            setPreviewModal({
                              title: `${r.filename} (${userLabel(r.userId)})`,
                              body: r.content || "No text content extracted.",
                            })
                          }
                          className="text-emerald-700 hover:underline font-medium"
                        >
                          View Resume
                        </button>
                        {r.cloudinaryUrl && (
                          <a
                            href={r.cloudinaryUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-blue-700 hover:underline font-medium"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Cloudinary
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === "applications" && (
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600">
                  <tr>
                    <th className="p-3">Added</th>
                    <th className="p-3">Company</th>
                    <th className="p-3">Role</th>
                    <th className="p-3">Stage</th>
                    <th className="p-3">Resume Used</th>
                    <th className="p-3">User</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filtered?.applications.map((a) => (
                    <tr key={a._id} className="hover:bg-neutral-50">
                      <td className="p-3 whitespace-nowrap">{formatDate(a.createdAt)}</td>
                      <td className="p-3 font-medium">{a.company}</td>
                      <td className="p-3">{a.role}</td>
                      <td className="p-3 uppercase">{a.stage}</td>
                      <td className="p-3">{a.resume_version_used || "—"}</td>
                      <td className="p-3">{userLabel(a.userId)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === "companies" && (
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600">
                  <tr>
                    <th className="p-3">Added</th>
                    <th className="p-3">Company</th>
                    <th className="p-3">Role</th>
                    <th className="p-3">HR / Target</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">User</th>
                    <th className="p-3">Mail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filtered?.companies.map((c) => (
                    <tr key={c._id} className="hover:bg-neutral-50">
                      <td className="p-3 whitespace-nowrap">{formatDate(c.createdAt)}</td>
                      <td className="p-3 font-medium">{c.company_name}</td>
                      <td className="p-3">{c.role}</td>
                      <td className="p-3">{c.target_person_name ? `${c.target_person_name} (${c.hr_email})` : c.hr_email}</td>
                      <td className="p-3 uppercase">{c.status}</td>
                      <td className="p-3">{userLabel(c.userId)}</td>
                      <td className="p-3">
                        {c.generated_mail ? (
                          <button
                            onClick={() =>
                              setPreviewModal({
                                title: `${c.company_name} — ${c.generated_subject || "Cold Mail"}`,
                                body: c.generated_mail,
                              })
                            }
                            className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-medium"
                          >
                            <Mail className="h-3.5 w-3.5" />
                            View Mail
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === "activities" && (
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600">
                  <tr>
                    <th className="p-3">Time</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Message</th>
                    <th className="p-3">User</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filtered?.activities.map((act) => (
                    <tr key={act._id} className="hover:bg-neutral-50">
                      <td className="p-3 whitespace-nowrap">{formatDate(act.createdAt)}</td>
                      <td className="p-3 font-mono">{act.type}</td>
                      <td className="p-3">{act.message}</td>
                      <td className="p-3">{userLabel(act.userId)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </main>

      <Dialog open={Boolean(previewModal)} onOpenChange={(o) => !o && setPreviewModal(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base">{previewModal?.title}</DialogTitle>
          </DialogHeader>
          <pre className="whitespace-pre-wrap text-xs leading-relaxed bg-neutral-50 border border-neutral-200 rounded-lg p-4 font-sans">
            {previewModal?.body}
          </pre>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(userDetailModal)} onOpenChange={(o) => !o && setUserDetailModal(null)}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base">
              {userDetailModal?.data?.user
                ? `${userDetailModal.data.user.fullName || userDetailModal.data.user.email} (${userDetailModal.data.user.isDemo ? "Demo" : userDetailModal.data.user.plan})`
                : "User Details (Read Only)"}
            </DialogTitle>
          </DialogHeader>
          {userDetailModal?.loading && <p className="text-xs text-neutral-500">Loading user history...</p>}
          {userDetailModal?.error && <p className="text-xs text-red-600">{userDetailModal.error}</p>}
          {userDetailModal?.data && (
            <div className="space-y-4 text-xs">
              <div>
                <h3 className="font-semibold mb-1.5">Resumes ({userDetailModal.data.resumes?.length || 0})</h3>
                <div className="space-y-1">
                  {(userDetailModal.data.resumes || []).map((r: any) => (
                    <div key={r._id} className="flex items-center justify-between border rounded-lg px-3 py-2 bg-neutral-50">
                      <span>{r.filename} — {r.label}</span>
                      <span className="space-x-2">
                        <button
                          onClick={() => setPreviewModal({ title: r.filename, body: r.content || "No text." })}
                          className="text-emerald-700 hover:underline font-medium"
                        >
                          View Text
                        </button>
                        {r.cloudinaryUrl && (
                          <a href={r.cloudinaryUrl} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline font-medium">
                            Cloudinary
                          </a>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-semibold mb-1.5">Jobs / Applications ({userDetailModal.data.applications?.length || 0})</h3>
                <div className="space-y-1">
                  {(userDetailModal.data.applications || []).map((a: any) => (
                    <div key={a._id} className="border rounded-lg px-3 py-2 bg-neutral-50">
                      <span className="font-medium">{a.company}</span> — {a.role} ({a.stage})
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-semibold mb-1.5">Cold Mails ({userDetailModal.data.companies?.length || 0})</h3>
                <div className="space-y-1">
                  {(userDetailModal.data.companies || []).map((c: any) => (
                    <div key={c._id} className="flex items-center justify-between border rounded-lg px-3 py-2 bg-neutral-50">
                      <span>{c.company_name} — {c.role} ({c.hr_email}) [{c.status}]</span>
                      {c.generated_mail && (
                        <button
                          onClick={() => setPreviewModal({ title: c.generated_subject || c.company_name, body: c.generated_mail })}
                          className="text-emerald-700 hover:underline font-medium"
                        >
                          View Mail
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-semibold mb-1.5">Permanent Audit Timeline ({userDetailModal.data.auditLogs?.length || 0})</h3>
                <div className="space-y-1 max-h-60 overflow-y-auto">
                  {(userDetailModal.data.auditLogs || []).map((l: any) => (
                    <div key={l._id} className="flex items-center justify-between border rounded-lg px-3 py-1.5 bg-neutral-50 gap-2">
                      <span><span className="font-mono">[{l.action}]</span> {l.summary}</span>
                      <span className="text-neutral-500 whitespace-nowrap">
                        {l.cloudinaryUrl && (
                          <a href={l.cloudinaryUrl} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline mr-2">
                            Cloudinary
                          </a>
                        )}
                        {formatDate(l.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  sub: string;
}) {
  return (
    <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
      <div className="flex items-center justify-between text-neutral-500 text-xs">
        <span>{label}</span>
        {icon}
      </div>
      <div className="text-2xl font-semibold text-neutral-900">{value}</div>
      <div className="text-[11px] text-neutral-500">{sub}</div>
    </div>
  );
}
