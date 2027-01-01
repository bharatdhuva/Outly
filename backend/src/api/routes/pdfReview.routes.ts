import { Router, Response } from "express";
import { AuthenticatedRequest } from "../../middleware/auth.js";
import { checkTailorLimit } from "../../middleware/limits.js";
import { blockDemo } from "../../middleware/demoGuard.js";
import { activityQueries, resumeVaultQueries } from "../../db/queries.js";
import { Choice, Review, generate, reviewQueue, processReview, failReview } from "../../queue/pdfReview.js";
import { env } from "../../config/env.js";

export const reviews = Router();
reviews.use(blockDemo("Sign in with a personal account to save private PDF reviews."));
reviews.use((_req,res,next) => { res.set("Cache-Control","private, no-store"); next(); });
const route = (fn:(req:AuthenticatedRequest,res:Response)=>Promise<unknown>) =>
  (req:AuthenticatedRequest,res:Response) => {
    if (!req.user) return res.sendStatus(401);
    if (req.params.id && !/^[a-f0-9]{24}$/.test(String(req.params.id))) return res.sendStatus(404);
    void fn(req,res).catch(() => res.status(503).json({error:"Could not process this review. Please retry."}));
  };

reviews.get("/formats",route(async (_req,res)=>{
  res.json({converter:process.env.PDF_CONVERTER==="true" && !!reviewQueue});
}));
reviews.get("/", route(async (req,res) => {
  res.json(await Review.find({userId:req.user!.id}).select("name createdAt status jobUrl").sort({createdAt:-1}).limit(50));
}));
const legacyLayoutError = "No editable lines. Upload a searchable PDF or use text mode.";

// The old parser stopped before contacting Gemini. Reuse the paid attempt
// and atomically claim the failed record so concurrent tabs cannot run it twice.
reviews.post("/:id/retry", route(async (req,res)=>{
  const row = await Review.findOneAndUpdate({
    _id:req.params.id, userId:req.user!.id, status:"failed", error:legacyLayoutError,
    layoutRetried:{$ne:true},
  }, {$set:{status:"processing",layoutRetried:true},$unset:{error:1}});
  if (!row) return res.status(409).json({error:"Review already retried. Refresh to see its current status."});
  try {
    if (reviewQueue) await reviewQueue.add({id:row.id},{jobId:row.id+"-layout"});
    else await processReview(row.id);
  } catch {
    await failReview(row.id);
  }
  res.status(202).json({id:row.id});
}));
// A previous generation could save an untouched PDF as a completed tailoring.
// Only recover empty, never-edited results once, using the original paid attempt.
reviews.post("/:id/refresh", route(async (req, res) => {
  const row = await Review.findOneAndUpdate({
    _id:req.params.id, userId:req.user!.id, status:"ready", revision:0,
    comparisonVersion:{$exists:false}, suggestions:{$size:0}, "result.changes":{$size:0},
  }, {$set:{status:"processing", comparisonVersion:2}});
  if (row) {
    try {
      if (reviewQueue) await reviewQueue.add({id:row.id},{jobId:row.id+"-comparison"});
      else await processReview(row.id);
    } catch {
      await failReview(row.id);
    }
  }
  res.status(202).json({ok:true});
}));

// Fetch the original separately so each PDF stays within the response size limit.
reviews.get("/:id/comparison", route(async (req, res) => {
  const row = await Review.findOne({_id:req.params.id, userId:req.user!.id})
    .select("status error layoutRetried comparisonVersion revision name jobTitle companyName jd suggestions choices result.keywords result.coverage result.before result.after result.pdf result.changes").lean();
  if (!row) return res.sendStatus(404);
  if (row.status !== "ready") {
    const canRetry = row.status === "failed" && row.error === legacyLayoutError && !row.layoutRetried;
    return res.json({status:row.status, error:row.error, canRetry});
  }
  if (!row.comparisonVersion && row.revision === 0 && row.suggestions?.length === 0 && !row.result.changes.length)
    return res.json({status:"refresh"});
  res.json({
    status:"ready",
    pdf:row.result.pdf,
    jd:row.jd,
    name:row.name ?? "",
    jobTitle:row.jobTitle ?? "",
    companyName:row.companyName ?? "",
    revision:row.revision ?? 0,
    suggestions:row.suggestions ?? [],
    choices:row.choices ?? [],
    keywords:row.result.keywords ?? [],
    highlights:row.result.changes ?? [],
    coverage:row.result.coverage ?? null,
    before:row.result.before ?? null,
    after:row.result.after ?? null,
  });
}));
reviews.get("/:id", route(async (req,res) => {
  const row = await Review.findOne({_id:req.params.id,userId:req.user!.id}).select(req.query.original ? "+source +converted" : "");
  if (!row) return res.sendStatus(404);
  const canRetry = row.status==="failed" && row.error===legacyLayoutError && !row.layoutRetried;
  res.json(req.query.original ? {source:row.converted || row.source} : {...row.toObject(),canRetry});
}));
// A PDF line may span macros. Export only unique, literal source matches.
reviews.get("/:id/source", route(async (req,res)=>{
  const row=await Review.findOne({_id:req.params.id,userId:req.user!.id,kind:"tex",status:"ready"}).select("+source");
  if(!row) return res.sendStatus(404);
  if(row.choices.some((c:Choice)=>c.status==="pending")) return res.sendStatus(409);
  const source=new TextDecoder("utf-8",{fatal:true}).decode(Buffer.from(row.source,"base64"));
  const patches:{offset:number;length:number;text:string}[]=[];
  for(const change of row.result.changes){
    const old=change.original.trim();
    const offset=source.indexOf(old);
    if(offset<0 || source.lastIndexOf(old)!==offset || /[^a-zA-Z0-9 .,():;!?'/-]/.test(old+change.text) ||
        source.slice(source.lastIndexOf("\n",offset)+1,offset).includes("%"))
      return res.status(422).json({error:"Some lines use macros or special characters. Only PDF export is available."});
    patches.push({offset,length:old.length,text:change.text});
  }
  let tex=source, end=source.length;
  for(const patch of patches.sort((a,b)=>b.offset-a.offset)){
    if(patch.offset+patch.length>end) return res.status(422).json({error:"Overlapping source lines."});
    tex=tex.slice(0,patch.offset)+patch.text+tex.slice(patch.offset+patch.length);
    end=patch.offset;
  }
  res.json({tex});
}));
reviews.delete("/:id", route(async (req,res) => {
  await Review.deleteOne({_id:req.params.id,userId:req.user!.id});
  res.json({ok:true});
}));
reviews.post("/", checkTailorLimit, route(async (req,res) => {
  const {vaultId,jd,jobUrl,jobTitle,companyName,kind="pdf"} = req.body;
  if (kind !== "pdf" && (!["tex","docx","ocr"].includes(kind) || !reviewQueue || process.env.PDF_CONVERTER!=="true"))
    return res.status(400).json({error:"Upload a searchable PDF."});
  const userId = req.user!.id;
  const vault = typeof vaultId === "string" ? await resumeVaultQueries.getById(vaultId,userId) : null;
  const source = vaultId ? vault?.fileData : req.body.source;
  if (typeof source !== "string" || !source.length || source.length > 4194304 ||
      (["ocr","pdf"].includes(kind) && !source.startsWith("JVBERi0")) ||
      (kind==="docx" && !source.startsWith("UEsD")) ||
      typeof jd !== "string" || !jd.trim() || jd.trim().length<80 || jd.length > 20000)
    return res.status(400).json({error:"Select a supported file up to 3 MB and paste the full job description (80+ characters). Re-upload if the original is unavailable."});
  const cleanTitle = typeof jobTitle === "string" ? jobTitle.trim().slice(0, 120) : "";
  const cleanCompany = typeof companyName === "string" ? companyName.trim().slice(0, 120) : "";
  const displayName = cleanTitle && cleanCompany ? `${cleanTitle} · ${cleanCompany}` : (cleanTitle || jd.trim().split("\n")[0].slice(0,90));
  const row = await Review.create({
    userId, source, kind, jd,
    jobTitle: cleanTitle,
    companyName: cleanCompany,
    jobUrl: typeof jobUrl==="string"?jobUrl.slice(0,1500):"",
    name: displayName,
  });
  try {
    await activityQueries.add(userId,"ats_tailor","Started PDF resume review");
    if (reviewQueue) await reviewQueue.add({id:row.id},{jobId:row.id});
    else await processReview(row.id);
  } catch {
    await failReview(row.id);
  }
  res.status(202).json({id:row.id});
}));
reviews.put("/:id", route(async (req,res) => {
  const {revision,choices} = req.body;
  if (!Number.isInteger(revision) || !Array.isArray(choices)) return res.sendStatus(400);
  const filter = {_id:req.params.id,userId:req.user!.id,revision,status:"ready"};
  const row = await Review.findOne(filter).select("+source +converted");
  if (!row) return res.status(409).json({error:"Review changed. Reopen it from history."});
  if (choices.length !== row.suggestions.length || choices.some((c,i) =>
      c?.id !== row.suggestions[i].id || typeof c.text !== "string" || c.text.length > 300 ||
      !["pending","accepted","rejected"].includes(c.status))) return res.sendStatus(400);
  const clean = choices.map(({id,text,status}:Choice)=>({id,text,status}));
  const result = await generate(row.converted || row.source,row.jd!,clean);
  if (result.error) return res.status(422).json({error:result.error});
  const updated = await Review.findOneAndUpdate(filter,{$set:{choices:clean,result},$inc:{revision:1}},{new:true});
  if (!updated) return res.status(409).json({error:"Reopen this review to see newer changes."});
  res.json(updated);
}));

reviews.post("/:id/regenerate-suggestion", route(async (req, res) => {
  const { original, current = "", section = "experience" } = req.body || {};
  if (typeof original !== "string" || !original.trim()) {
    return res.status(400).json({ error: "Original line text is required." });
  }
  const row = await Review.findOne({ _id: req.params.id, userId: req.user!.id }).select("jd status").lean();
  if (!row || row.status !== "ready" || !row.jd) {
    return res.status(404).json({ error: "Review not found or not ready." });
  }
  const response = await fetch(env.getPythonAtsUrl() + "/api/ats/pdf-regenerate-line", {
    method: "POST",
    signal: AbortSignal.timeout(25000),
    headers: {
      "Content-Type": "application/json",
      "X-Internal-Key": env.PYTHON_ATS_INTERNAL_KEY || "",
      "x-vercel-protection-bypass": process.env.VERCEL_AUTOMATION_BYPASS_SECRET || "",
    },
    body: JSON.stringify({
      original: original.slice(0, 300),
      current: typeof current === "string" ? current.slice(0, 300) : "",
      section: typeof section === "string" ? section.slice(0, 40) : "experience",
      jd: row.jd,
    }),
  });
  const data = await response.json();
  if (!response.ok || !data?.text) {
    return res.status(response.status || 503).json({ error: data?.detail || data?.error || "Could not regenerate suggestion." });
  }
  res.json({ text: String(data.text), reason: String(data.reason || "") });
}));
