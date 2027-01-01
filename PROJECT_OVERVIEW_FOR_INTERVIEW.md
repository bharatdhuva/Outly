# Outly
**A job-search workspace that helps candidates evaluate résumés, find openings, track applications, and review personalized outreach before sending.**

## 1. Project Overview

- **Problem.** Candidates often manage job listings, résumé versions, application stages, and recruiter conversations in separate tools. Outly brings those tasks together so candidates can decide which roles to pursue, choose a résumé, and track what they have already done.
- **Audience.** The primary user is an individual job seeker managing several applications. The administrative interface supports account and usage oversight.
- **Status.** The code supports a working MVP with demo accounts, free and Pro plans, payment integration, and deployment configuration. Automated follow-up delivery is incomplete. The repository does not establish production traffic, active users, or revenue.

## 2. Architecture Overview

Outly has a React single-page application, a modular Express backend, and a separate Python service for résumé analysis. Express owns authentication, usage checks, persistence, and external integrations. FastAPI handles document analysis and returns structured results. MongoDB stores the application's durable state.

Most business features run together in the Node.js process. Routes handle HTTP requests and some business logic, query helpers wrap common database operations, and specialized modules handle AI and email. The Python service is the main independently deployable boundary.

**Important folders and entry points**

| Location | Responsibility |
|---|---|
| `frontend/src/main.tsx`, `App.tsx` | Mount React, configure providers, and route visitors to public and protected screens. |
| `frontend/src/pages/`, `components/`, `lib/api.ts` | Implement workflows, shared dashboard UI, and the HTTP client that attaches the bearer token. |
| `backend/src/index.ts`, `api/server.ts` | Start the standalone server, connect to MongoDB, schedule recurring tasks, and configure Express middleware and route prefixes. |
| `backend/src/api/routes/`, `middleware/` | Handle auth, dashboard, applications, résumés, ATS, outreach, search, settings, analytics, logs, payments, and admin operations. Apply access checks, quotas, upload handling, and input sanitization. |
| `backend/src/db/` | Define Mongoose schemas and indexes in `models.ts`, manage connections in `connection.ts`, and centralize common reads and writes in `queries.ts`. |
| `backend/src/ai/`, `automation/coldmail/` | Retrieve company context, generate drafts, import leads, scrape company pages, and deliver approved emails. |
| `backend/src/jobs/`, `queue/` | Schedule follow-up checks and keep-alive requests. The queue adapters currently simulate job submission. |
| `python-ats/app/main.py`, `api/`, `models/`, `services/`, `prompts/` | Configure FastAPI, validate requests and responses, parse documents, calculate scores, retrieve evidence, and request model feedback. |
| `python-ats/tests/` | Test parsing, skill extraction, matching, scoring, and API behavior with résumé and job-description fixtures. |
| `api/index.js`, `api/python_ats.py`, `vercel.json` | Adapt the two APIs for Vercel and route browser navigation to the built frontend. |

**System and data flow**

1. **Sign in.** Express verifies credentials or a Google token and issues a signed JWT. The browser stores it in local storage. The shared API client sends it as an `Authorization: Bearer` header.
2. **Upload and analyze.** The browser posts a file to `/api/ats/parse-file`. Node tries local extraction first and can delegate parsing to Python. The browser submits the extracted text and optional job description to `/api/ats/score`.
3. **Enforce access and compute.** Express checks the session and quota, then calls FastAPI with an internal key. Python validates the text, computes a score, and optionally adds model feedback. Express checks the response for a numeric score, records activity and audit information, and returns JSON.
4. **Track a role.** A request to `/api/applications` persists a user-owned application. React Query caches the list. On a stage change, the UI saves a snapshot and updates immediately. A failed write restores the snapshot.
5. **Contact a company.** A company record moves from imported lead through research, generation, approval, and delivery. The sender records delivery status in MongoDB so the next dashboard refresh reflects the outcome.

**Data model.** A user can own multiple `Company`, `Application`, and `ResumeVault` documents. A company tracks outreach, while an application tracks the hiring process. Keeping these states separate allows a candidate to contact a company before applying. Compound indexes such as `(userId, stage)` and `(userId, createdAt)` support filtered lists and recent activity. A unique `(userId, key)` index prevents duplicate settings. TTL indexes expire selected demo documents.

## 3. Tech Stack

Versions below reflect manifest ranges and runtime configuration. Exact installed versions can vary by lockfile and environment.

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React ^18.3.1, TypeScript ^5.8.3, Vite ^5.4.19, SWC, React Router ^6.30.1 | Component rendering, typed UI, local builds, and client routing |
| UI and state | TanStack React Query ^5.83.0, Tailwind CSS ^3.4.17, Radix UI, React Hook Form ^7.61.1, Zod ^3.25.76, Recharts ^2.15.4, Framer Motion ^12.38.0 | Server data caching, forms, validation, charts, and transitions |
| Backend | Node.js, TypeScript ^5.9.3, Express ^4.21.2, tsx ^4.21.0, Axios ^1.7.9, Zod ^4.6.7 | REST endpoints, middleware, integrations, and development runtime |
| Database | MongoDB, Mongoose ^9.7.2 | Document storage, schema validation, compound indexes, and demo expiration |
| Auth | bcrypt ^6.0.0, jsonwebtoken ^9.0.3, Google OAuth, Helmet ^8.2.0, CORS ^2.8.5 | Password hashing, signed sessions, Google identity, and HTTP protections |
| Python API | Python 3.11 in Docker, FastAPI ≥0.115, Uvicorn ≥0.32, Pydantic ≥2.9 | Typed analysis endpoints and input validation |
| Analysis and AI | NumPy ≥2.0, scikit-learn ≥1.5, LangChain JS ^1.5.18, Python LangChain ≥0.3, Gemini | Skill matching, vector similarity, retrieval, and generated feedback |
| Documents | Multer ^1.4.5-lts.1, pdf-parse ^2.4.5, Mammoth ^1.12.0, pypdf ≥5.1, python-docx ≥1.1.2, Cloudinary ^1.41.3 | File uploads, text extraction, and optional remote storage |
| External services | JSearch via RapidAPI, Google APIs ^144.0.0, Nodemailer ^6.9.16, Razorpay ^2.9.6 | Job discovery, Gmail drafts, delivery, and checkout |
| Other tools | node-cron ^3.0.3, Winston ^3.17.0, pytest ≥8.3, ESLint ^9.32, npm | Scheduling, logging, tests, linting, and builds |
| Deployment | Vercel functions, Render service definitions, Python Dockerfile, PM2 configuration, GitHub Actions keep-alive workflow | Alternative hosting and process-management options |

## 4. Key Features & Implementation

- **Job discovery →** `POST /api/scraper/jobs` queries JSearch using role, location, and experience preferences. The backend handles provider rate limits with delayed retries and normalizes results for the UI.
- **Résumé vault →** The upload route extracts text and saves metadata plus Base64 file data in MongoDB. It can also store a Cloudinary URL. Users can select a default résumé and retrieve a saved file. Embedding binaries simplifies retrieval but increases document size and backup costs.
- **Applicant tracking system (ATS) review →** `services/ats.py` checks contact information, sections, length and formatting, bullet quality, keywords, and readability. Rules determine the numeric score. Gemini can add feedback. If feedback fails, Python can return the score with a warning.
- **Job fit →** `services/matcher.py` combines **55% skill overlap, 30% semantic similarity, and 15% seniority fit** by default. It reports matched skills and missing requirements. The weights are configurable. If hosted embeddings fail, local TF-IDF vectors provide a lexical similarity estimate.
- **Résumé tailoring →** `/api/ats/tailor` retrieves passages relevant to the job description and supplies them to the model as evidence. This gives the model concrete experience to draw from. The candidate should still verify every proposed claim.
- **Application tracking →** `Applications.tsx` supports saved, applied, interview, offer, and rejected stages. React Query manages server data and optimistic updates. Component state handles temporary UI choices, while local storage retains session and display preferences.
- **Personalized outreach →** Candidates add leads manually or by CSV. The Gemini generation path cleans and splits company content, caches an in-memory vector index, retrieves relevant passages, and uses them to draft a message. The user can edit, approve, skip, or create a Gmail draft.
- **Delivery and follow-ups →** `POST /api/coldmail/send-approved` sends up to three approved messages per request, subject to remaining allowance. Success records `mail_sent`. A failed attempt can return the record to `approved`. Cron can find due follow-ups, but the mock queue does not deliver them.
- **Accounts and plans →** Passwords use bcrypt with cost 10. Standard JWTs last seven days and demo tokens last 25 minutes. Demo guards block actions such as real sends. Free-tier checks use account and IP activity over rolling windows. Razorpay checkout creates orders and verifies payment signatures.
- **Activity and updates →** Dashboard and analytics routes expose usage data. The cold-mail screen polls every 30 seconds. Express exposes server-sent events at `/api/logs/stream`, but `Logs.tsx` currently simulates new entries. End-to-end live log streaming remains unfinished.

## 5. Important Technical Decisions

| Decision | Benefit | Trade-off or next improvement |
|---|---|---|
| Keep most business logic in Express and isolate Python analysis | One API coordinates user identity and quotas. Python can use its document and numerical libraries independently. | The service call adds latency and another failure mode. Add contract tests for response fields, timeouts, and error handling. |
| Separate deterministic scoring from generated advice | The same inputs and rules yield a reproducible score even when Gemini is unavailable. | A heuristic score cannot predict an employer's screening decision. Evaluate it against labeled examples and version the rules. |
| Use per-user document indexes | Common dashboard queries can filter by owner and stage or date. | Indexes do not enforce ownership. Test cross-account reads, edits, downloads, and deletes at the API boundary. |
| Require explicit outreach approval | Candidates retain control over externally visible AI output. | Inline delivery increases request time. Add atomic job claims, durable workers, retry limits, and duplicate-send protection. |
| Cache company vectors in memory | Repeated drafts can reuse embeddings within one process without operating a vector database. | Cold starts and multiple instances lose or duplicate the cache. Measure hit rates before adopting shared storage. |
| Support standalone and serverless entry points | The same Express app can run locally or behind a function adapter. | Vercel imports the app directly and skips the standalone cron startup. Use an external scheduler for reliable recurring work. |

**Priority hardening work**

1. **Make paid access server-authoritative.** The authenticated plan-update route accepts a requested plan independently of checkout. Restrict that path, calculate prices on the server, bind each order to its owner and plan, and grant access once after verified payment.
2. **Reduce sensitive-data exposure.** Startup logging includes the database URI, and ATS audit records can contain résumé excerpts. Redact credentials and minimize retained personal data. Require explicit secrets and a configured internal key in deployed environments.
3. **Strengthen session handling.** Browser scripts can read the current local-storage token. Consider shorter-lived credentials with secure, HttpOnly cookies and CSRF protection. Keep authorization checks on the server.
4. **Expand integration testing.** Cover concurrent send requests, payment retries, tenant isolation, and Node-to-Python schema compatibility. Add a readiness check that confirms MongoDB connectivity because the standalone HTTP listener starts before the database connection finishes.

## 6. How to Run the Project

**Prerequisites.** Use Node.js 22.13+ with npm, Python 3.11, and a reachable local MongoDB instance or Atlas database. The commands below use PowerShell from the repository root. The local API and UI use separate npm installations.

**1. Install dependencies and prepare configuration.** These commands preserve existing environment files.

```powershell
npm ci --prefix backend
npm ci --prefix frontend
py -3.11 -m venv python-ats/.venv
.\python-ats\.venv\Scripts\python.exe -m pip install -r python-ats/requirements.txt

foreach ($folder in 'backend', 'frontend', 'python-ats') {
    if (!(Test-Path "$folder/.env")) {
        Copy-Item "$folder/.env.example" "$folder/.env"
    }
}
```

**2. Configure the local services.** Replace example values with local settings. Generate separate random secrets for JWT signing and service authentication. Use the same service key on both sides of the Python connection.

| File | Important variables |
|---|---|
| `backend/.env` | Set `MONGODB_URI`, `JWT_SECRET`, `PORT=3001`, `CLIENT_ORIGIN=http://localhost:3000`, `PYTHON_ATS_URL=http://127.0.0.1:8000`, and `PYTHON_ATS_INTERNAL_KEY`. Set `FOLLOWUP_ENABLED=false` for a local walkthrough. |
| `python-ats/.env` | Set `INTERNAL_API_KEY` to match the Node service key. Configure `GEMINI_API_KEY` for hosted AI feedback and tailoring. |
| `frontend/.env` | Use `VITE_API_URL=/api` for Vite's local proxy. Set `VITE_GOOGLE_CLIENT_ID` and `VITE_RAZORPAY_KEY_ID` when testing those integrations. Browser variables are public. |
| Optional backend integrations | Configure `RAPIDAPI_KEY` for search, `GEMINI_API_KEY` for generation, `GOOGLE_CLIENT_ID` for sign-in, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, and `GMAIL_REDIRECT_URI` for Gmail OAuth, and `RAZORPAY_KEY_ID` plus `RAZORPAY_KEY_SECRET` for checkout. Use test credentials where available. |

**3. Start each process in its own terminal**, beginning at the repository root in each one.

```powershell
# Terminal 1
Set-Location python-ats
.\.venv\Scripts\python.exe run.py
```

```powershell
# Terminal 2
npm run dev --prefix backend
```

```powershell
# Terminal 3
npm run dev --prefix frontend
```

**4. Verify the setup.** Open [Outly](http://localhost:3000). Vite proxies `/api` requests to port 3001. Check both health endpoints and confirm a database-backed operation such as saving an application. From a fresh terminal at the root, run the following checks.

```powershell
Invoke-RestMethod http://127.0.0.1:3001/health
Invoke-RestMethod http://127.0.0.1:8000/health
npm run build --prefix backend
npm run build --prefix frontend
Set-Location python-ats
.\.venv\Scripts\python.exe -m pytest -q
```

For a self-contained interview demo, use a sample résumé and job description, explain the score breakdown, and change an application stage. Skip real email delivery and payment unless test accounts are configured.

## 7. Points I Should Highlight in Interview

1. **Explain the service boundary.** Walk through a scoring request from React to Express to FastAPI and back. Identify where identity, quotas, validation, scoring, and audit logging happen.
2. **Distinguish résumé quality from job fit.** A well-structured résumé can still lack required skills. Explain why these are separate endpoints and show how the weighted match score exposes gaps.
3. **Demonstrate failure handling.** Explain the difference between losing optional Gemini feedback and losing the scoring service. Only the former still produces a valid Python score.
4. **Show a reversible UI update.** Describe how the tracker cancels pending reads, snapshots cached data, applies a stage change, and restores the snapshot on failure.
5. **Connect indexes to actual queries.** Use the application board to explain why a user-and-stage index helps. Discuss ownership checks separately from query performance.
6. **Trace a generated email to delivery.** Cover retrieval, human review, bounded sends, and the risk of two workers selecting the same message.
7. **Be clear about operational maturity.** Identify which jobs run under the standalone entry point, why mock queues cannot guarantee delivery, and how to measure retries, latency, and failures after introducing durable workers.

## 8. Possible Interview Questions & Suggested Answers

**1. Why split this project across Node.js and Python?**

Express coordinates account access, data, and integrations. Python owns parsing, matching, and numerical analysis. That separation lets the analysis service evolve independently. The cost is an HTTP boundary that needs timeouts, monitoring, and contract tests.

**2. How is the match score calculated, and what does it mean?**

The default calculation gives 55% to skills, 30% to semantic similarity, and 15% to seniority. For component scores of 80, 70, and 60, the result is 74 out of 100. It is an advisory measure of fit. It does not estimate the probability of an interview.

**3. What happens when an AI dependency fails?**

Python can return rule-based scoring with a warning if Gemini feedback fails. Matching can fall back to local TF-IDF, which is less sensitive to synonyms. If Python itself fails, the Express scoring route surfaces an error. Its 55-second timeout leaves headroom under the configured 60-second function limit.

**4. How do you keep one user's data separate from another's?**

The API verifies the JWT and uses the authenticated user ID to scope database operations. For any resource addressed by ID, I would test that a second account cannot read or mutate it. A valid token alone establishes identity, not ownership.

**5. How would you prevent duplicate outreach as traffic grows?**

The current batch limit controls request size but cannot prevent concurrent selection. I would atomically claim each approved message, persist a unique delivery attempt, and enqueue it for a worker. If a provider times out after accepting a send, I would reconcile the outcome before retrying.

**6. Why use MongoDB, and when would you change the storage design?**

Company research, résumé metadata, and application records fit document-oriented reads. The main pressure point is Base64 file storage. As volume grows, I would put binaries in private object storage and keep ownership, metadata, and object references in MongoDB.

**7. What would you change before enabling paid access at scale?**

I would remove direct client control over paid plans, derive the price from a server-side catalog, and persist the intended user and plan against each order. After verifying payment status, amount, currency, and signature, I would apply the entitlement once and test duplicate callbacks.

**8. How would you evaluate whether the résumé analysis is actually useful?**

I would start with consented, labeled résumé and job pairs across roles and seniority levels. I would measure skill extraction precision and recall, compare rankings with human judgments, and inspect false negatives. The existing tests check implementation behavior. A labeled evaluation would test whether the output supports good decisions.
