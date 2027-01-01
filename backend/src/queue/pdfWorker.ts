import { connectDB } from "../db/connection.js";
import { reviewQueue, processReview, failReview } from "./pdfReview.js";

if (!reviewQueue || !await connectDB()) throw new Error("Enable PDF_REVIEW_QUEUE and connect MongoDB");
reviewQueue.on("failed", async job => {
  console.error(JSON.stringify({event:"pdf_review_failed", attempt:job.attemptsMade}));
  if (job.attemptsMade >= 2) await failReview(job.data.id);
});
await reviewQueue.process(1, job => processReview(job.data.id));
