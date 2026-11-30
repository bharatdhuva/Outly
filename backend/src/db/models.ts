import mongoose from "mongoose";

// 1. User Model
const UserSchema = new mongoose.Schema({
  email: { type: String, unique: true, required: true },
  passwordHash: { type: String, required: true },
  fullName: String,
  profilePic: String,
  role: { type: String, enum: ["user", "demo"], default: "user" },
  isDemo: { type: Boolean, default: false },
  demoExpiresAt: Date,
  plan: { type: String, enum: ["free", "pro"], default: "free" },
  planExpiresAt: Date,
  createdAt: { type: Date, default: Date.now }
});

// TTL index to auto-delete expired demo accounts in MongoDB
UserSchema.index({ demoExpiresAt: 1 }, { expireAfterSeconds: 0 });
UserSchema.index({ isDemo: 1, demoExpiresAt: 1 });

export const User = mongoose.model("User", UserSchema);

// 2. Company/Leads Model
const CompanySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  company_name: { type: String, required: true },
  role: { type: String, required: true },
  hr_email: { type: String, required: true },
  linkedin_url: String,
  website_url: String,
  target_person_name: String,
  target_person_role: String,
  key_skills: String,
  experience_level: String,
  sender_name: String,
  sender_location: String,
  status: { type: String, default: "pending" },
  scraped_context: String,
  generated_subject: String,
  generated_mail: String,
  personalization_hook: String,
  sent_at: Date,
  reply_detected_at: Date,
  followup_sent_at: Date,
  followup_status: String,
  error_message: String,
  generated_variants_json: String,
  demoExpiresAt: Date,
  createdAt: { type: Date, default: Date.now }
});
CompanySchema.index({ userId: 1, createdAt: -1 });
CompanySchema.index({ userId: 1, sent_at: 1 });
CompanySchema.index({ userId: 1, status: 1, reply_detected_at: 1 });
CompanySchema.index({ demoExpiresAt: 1 }, { expireAfterSeconds: 0 });
export const Company = mongoose.model("Company", CompanySchema);

// 5. Notification Log Model
const NotificationLogSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  type: String,
  message: String,
  whatsapp_status: String,
  sent_at: { type: Date, default: Date.now }
});
NotificationLogSchema.index({ userId: 1, sent_at: -1 });
export const NotificationLog = mongoose.model("NotificationLog", NotificationLogSchema);

// 6. Settings Model
const SettingSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  key: { type: String, required: true },
  value: String
});
// Compound unique index so each user can have only one value per key
SettingSchema.index({ userId: 1, key: 1 }, { unique: true });
export const Setting = mongoose.model("Setting", SettingSchema);

// 7. Activity Log Model
const ActivityLogSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  type: { type: String, required: true },
  message: { type: String, required: true },
  meta: String,
  demoExpiresAt: Date,
  createdAt: { type: Date, default: Date.now }
});
ActivityLogSchema.index({ userId: 1, type: 1, createdAt: -1 });
ActivityLogSchema.index({ userId: 1, createdAt: -1 });
ActivityLogSchema.index({ demoExpiresAt: 1 }, { expireAfterSeconds: 0 });
export const ActivityLog = mongoose.model("ActivityLog", ActivityLogSchema);

// 8. Application Model
const ApplicationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  company: { type: String, required: true },
  role: { type: String, required: true },
  jd_url: String,
  stage: { type: String, enum: ['saved', 'applied', 'interview', 'offer', 'rejected'], default: 'saved' },
  resume_version_used: String,
  notes: String,
  email_history: { type: String, default: "[]" }, // Saved as JSON string for compatibility
  demoExpiresAt: Date,
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});
ApplicationSchema.index({ userId: 1, createdAt: -1 });
ApplicationSchema.index({ userId: 1, stage: 1 });
ApplicationSchema.index({ demoExpiresAt: 1 }, { expireAfterSeconds: 0 });
export const Application = mongoose.model("Application", ApplicationSchema);

// 9. Resume Vault Model
const ResumeVaultSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  filename: { type: String, required: true },
  label: { type: String, required: true },
  content: String,
  fileData: { type: String, select: false }, // Base64 encoded binary file data for production durability
  mimeType: String,
  is_default: { type: Number, default: 0 }, // 0 or 1 for compatibility
  cloudinaryUrl: String,
  demoExpiresAt: Date,
  createdAt: { type: Date, default: Date.now }
});
ResumeVaultSchema.index({ userId: 1, createdAt: -1 });
ResumeVaultSchema.index({ demoExpiresAt: 1 }, { expireAfterSeconds: 0 });
export const ResumeVault = mongoose.model("ResumeVault", ResumeVaultSchema);

// 10. IP Usage Tracking Model (prevents multi-browser / multi-account bypass)
const IpUsageSchema = new mongoose.Schema({
  ip: { type: String, required: true },
  scope: { type: String, enum: ["demo", "free"], required: true },
  feature: {
    type: String,
    enum: ["demo_session", "ats_check", "ats_tailor", "coldmail_generate", "resume_upload", "company_lead"],
    required: true,
  },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  createdAt: { type: Date, default: Date.now },
});
IpUsageSchema.index({ ip: 1, scope: 1, feature: 1, createdAt: -1 });
export const IpUsage = mongoose.model("IpUsage", IpUsageSchema);

// 11. Page Visit / Visitor Tracking Model
const PageVisitSchema = new mongoose.Schema({
  ip: { type: String, required: true },
  path: { type: String, required: true },
  referrer: { type: String, default: "" },
  userAgent: { type: String, default: "" },
  country: { type: String, default: "" },
  city: { type: String, default: "" },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  isDemo: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});
PageVisitSchema.index({ createdAt: -1 });
PageVisitSchema.index({ ip: 1, createdAt: -1 });
export const PageVisit = mongoose.model("PageVisit", PageVisitSchema);

// 12. Permanent Admin Audit Log (never auto-deleted, even for expired demo users)
const AuditLogSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  userEmail: { type: String, default: "" },
  userName: { type: String, default: "" },
  isDemo: { type: Boolean, default: false },
  ip: { type: String, default: "" },
  category: {
    type: String,
    enum: ["auth", "ats", "resume", "job_search", "tracker", "coldmail"],
    required: true,
  },
  action: { type: String, required: true },
  summary: { type: String, required: true },
  cloudinaryUrl: { type: String, default: "" },
  details: { type: mongoose.Schema.Types.Mixed },
  createdAt: { type: Date, default: Date.now },
});
AuditLogSchema.index({ createdAt: -1 });
AuditLogSchema.index({ userId: 1, createdAt: -1 });
AuditLogSchema.index({ userEmail: 1, createdAt: -1 });
AuditLogSchema.index({ category: 1, createdAt: -1 });
export const AuditLog = mongoose.model("AuditLog", AuditLogSchema);
