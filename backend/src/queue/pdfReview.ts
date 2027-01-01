import { convert } from "./convert.js";
import mongoose from "mongoose";
import Bull from "bull";
import { env } from "../config/env.js";

export interface Choice {
  id: string;
  text: string;
  status: "pending" | "accepted" | "rejected";
}

const schema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  name: String, jobTitle: String, companyName: String, jobUrl: String, jd: String,
  kind: String, converted: {type:String,select:false},
  source: { type: String, required: true, select: false },
  status: { type: String, default: "processing" },
  revision: { type: Number, default: 0 },
  error: String, layoutRetried: Boolean, comparisonVersion: Number,
  suggestions: mongoose.Schema.Types.Mixed,
  choices: mongoose.Schema.Types.Mixed,
  result: mongoose.Schema.Types.Mixed,
}, { timestamps: true });
schema.index({ userId: 1, createdAt: -1 });
export const Review = mongoose.model("PdfReview", schema);

export const reviewQueue = process.env.PDF_REVIEW_QUEUE === "true"
  ? new Bull<{id: string}>("pdf-review", env.REDIS_URL, {
      defaultJobOptions: { attempts: 2, backoff: 3000, removeOnComplete: true, removeOnFail: 50 },
    }) : null;
reviewQueue?.on("error", () => console.error("PDF review queue connection failed"));

export async function generate(source: string, jd: string, edits?: Choice[]) {
  const response = await fetch(env.getPythonAtsUrl() + "/api/ats/pdf-review", {
    method: "POST", signal: AbortSignal.timeout(58000),
    headers: {
      "Content-Type": "application/json",
      "X-Internal-Key": env.PYTHON_ATS_INTERNAL_KEY || "",
      "x-vercel-protection-bypass": process.env.VERCEL_AUTOMATION_BYPASS_SECRET || "",
    },
    body: JSON.stringify({source, jd, edits: edits?.filter(c => c.status !== "rejected").map(
      ({id,text}) => ({id,text,reason:"Reviewed"}))}),
  });
  const data = await response.json();
  if (response.status === 422) return {error: String(data.error)};
  if (!response.ok || !data.pdf || !Array.isArray(data.changes)) throw new Error("PDF processing unavailable");
  return data;
}

export async function processReview(id: string) {
  const filter = {_id:id, status:"processing"};
  const row = await Review.findOne(filter).select("+source");
  if (!row) return;
  let converted: string | undefined;
  if (row.kind && row.kind !== "pdf") {
    try { converted = await convert(row.source,row.kind); }
    catch {
      await Review.updateOne(filter,{status:"failed",error:"Unable to convert. Export a searchable PDF locally and retry."});
      return;
    }
  }
  const result = await generate(converted || row.source, row.jd!);
  await Review.updateOne(filter, result.error ? {status:"failed", error:result.error} : {
    status:"ready", comparisonVersion:2, converted, suggestions:result.changes, result,
    choices:result.changes.map(({id,text}:Choice) => ({id,text,status:"pending"})),
  });
}

export async function failReview(id: string) {
  await Review.updateOne({_id:id,status:"processing"}, {status:"failed",error:"PDF processing unavailable. Try again later."});
}
