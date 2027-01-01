# Resume review rollout

## Implementation checklist

- [x] 1–2. Existing React, Express, MongoDB, vault, plan middleware and Python ATS audited. One private PdfReview record per run. No destructive migration. Mongoose creates pdfreviews and its user and date indexes. If automatic indexes are off, create indexes on userId and on {userId:1,createdAt:-1}.
- [x] 3–5. Searchable PDF line extraction, structured Gemini suggestions and conservative in-place changes. Unsupported lines stay unchanged.
- [ ] 6. DOCX, single-file TeX and English scan conversion implemented behind flags. Container validation outstanding.
- [ ] 7. Redis worker implemented with the existing Bull package. Live Redis and recovery tests outstanding.
- [x] 8–10. PDF.js highlights, review, comparison, persisted choices, history, deterministic ATS and clean PDF download.
- [ ] 11. Unit, provider and browser checks run. Authenticated staging, real Overleaf samples, conversion and production load tests outstanding.
- [ ] 12. Deployment instructions prepared. No staging or production release.

## Paths and data flow

JobSearch.tsx passes listing context to ResumeTailor.tsx. Paste the full JD when the listing lacks one. Choose a vault PDF or upload one, then choose Tailor PDF. PdfReview.tsx uses the authenticated fetchApi helper. The /api/ats/reviews routes in backend/src/api/routes/pdfReview.routes.ts enforce ownership, block demo persistence, apply existing creation limits and check revisions on writes. History shows the latest 50 reviews. Delete removes the review and its source copy, independently of vault deletion. Review copies have no automatic expiry. Establish retention and account erasure procedures before rollout.

backend/src/queue/pdfReview.ts submits only a record ID to Redis when enabled. Otherwise the request waits for Python. The worker calls the internal FastAPI /api/ats/pdf-review route. python-ats/app/services/pdf_review.py sends eligible lines and the JD to Gemini using services/llm.py. Contact filtering is partial. Review provider terms and privacy disclosures. Python regenerates from immutable bytes on every save, compares pixels outside edited rectangles, checks links and extraction, and calls score_resume without a second model opinion. Scores can stay unchanged. Yellow rectangles are HTML controls. Accept edits commits manual text. Only committed decisions survive refresh. Undo and redo stacks are local to the open editor. Each new run creates a separate record. Within a run, the current output replaces the previous output.

## Local run and deployment

Use existing project env files. Set MONGODB_URI, JWT_SECRET, PYTHON_ATS_URL and a private PYTHON_ATS_INTERNAL_KEY on the backend. On Python configure the matching INTERNAL_API_KEY and GEMINI_API_KEY. Keep Python private. Use the existing authentication and frontend proxy configuration. Install dependencies from the updated requirements and package locks. Review PyMuPDF licensing before distribution.

Run in separate terminals from the repository root.

    cd python-ats
    python -m pip install -r requirements.txt
    python -m uvicorn app.main:app --host 127.0.0.1 --port 8000

    npm ci --prefix backend
    npm run dev --prefix backend

    npm ci --prefix frontend
    npm run dev --prefix frontend

For staging deploy the updated Python service first, check /health, then build the backend and frontend with npm run build in each directory. Start Node with npm start in backend. Serve frontend/dist through the existing deployment. Use the same Python service URL for API and worker. Check upload and response size limits at each proxy. Input and generated PDFs are limited to 3 MiB each, base64 encoded. Restrict CPU, memory and concurrency for untrusted PDF processing. Avoid logging request bodies or provider headers.

For durable processing set PDF_REVIEW_QUEUE=true and REDIS_URL on both API and worker. Start a persistent process from backend with npm run worker:pdf after build. Use a private Redis instance with no eviction. Monitor pdf-review waiting, failed and stalled counts, worker process health and pdf_review_failed events. One job runs per worker, with two attempts for transient processing errors. Alert on stale processing records. An interrupted inline request may leave a pending record. Disable creation or drain the queue before rollback. To return to inline PDF operation disable both flags and restart the API.

Optional converter setup on a dedicated worker host with a restricted rootless Docker runtime

    cd backend
    docker build -t outly-converter:1 converter

Set PDF_CONVERTER=true on worker and API only after testing the image. The API needs no container runtime access. Never mount the host Docker socket inside the document converter. The worker starts one offline, non-root, read-only container per conversion, with bounded temporary storage, CPU, memory and timeout. No host directories are mounted. LibreOffice and pdfLaTeX produce a baseline PDF. All edits then operate on that PDF. Printable TeX drafts require unique literal matches and are not recompiled. Multi-file projects, complex macros and custom fonts may need local PDF export. OCR replaces layout only by explicit selection. Templates live in frontend/public/templates.

## Verification

From python-ats run python -m pytest -q. Run python -m scripts.check_pdf_review only for a live synthetic Gemini request. From frontend build first, set REVIEW_PYTHON to a Python executable with PyMuPDF and run npx playwright test e2e/pdf-review.spec.ts --workers=1 with Chrome installed. Browser tests use API fixtures. Recheck real authentication, cross-user denial, vault read, persistence, download, worker restart, queue failure and deletion on staging.

Only flat, upright PDFs of at most eight pages are eligible. Adjacent fragments with matching style and baseline are joined before fit and factual checks. Bullets, style changes and column gaps delimit runs. Linked runs are skipped. Embedded TrueType fonts are reused when recognized and complete, otherwise a matching standard family is attempted. This does not guarantee identical typography. Current validation is conservative and may reject legitimate edits. Review the entire export, especially custom fonts, OCR, bullets and multi-column reading order.
