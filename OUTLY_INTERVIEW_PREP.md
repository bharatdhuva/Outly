# Outly — Interview Speaking Guide

**Outly helps job seekers find openings, evaluate and tailor résumés, track applications, and review personalized emails before sending them.**

Use the first sentence of each answer for a quick response. Expand with the example when the interviewer asks for more detail. Use live assistance only when the interviewer permits it.

### Project Introduction (30–40 seconds)

**Tell me about your project.**

I built Outly because job seekers often have their résumé versions, applications, and recruiter conversations scattered across different tools. In Outly, I can find a role, compare my résumé with the job description, track my application, and review a personalized outreach email in one place.

I used React, Express, and MongoDB for the main application and built a Python service for résumé analysis. One decision I’m particularly happy with was keeping the scoring rules separate from AI feedback. That means I can explain the score even when the AI provider is unavailable.

### Architecture Explanation

**Explain Outly’s architecture.**

I built a React single-page application, a modular Node.js backend, and a separate Python service for résumé analysis. Express handles authentication, usage limits, database access, and integrations like job search and Gmail. FastAPI handles document analysis and matching. MongoDB stores user accounts, résumés, applications, outreach records, and activity.

Most business features run in one Node process. Python is the main service I can deploy and scale independently.

```text
React browser app
       |
       | REST requests with a bearer token
       v
Express API  ------> MongoDB
       |-----------> JSearch, Gmail, Razorpay
       |-----------> Company retrieval and email generation
       |
       | Internal HTTP request
       v
FastAPI ----> Parsing, scoring, matching and résumé tailoring
       |----> Gemini for supported AI features
```

**Walk me through a résumé upload from the browser to the result.**

1. I send the file to `POST /api/ats/parse-file`. Node tries to extract text locally. If parsing fails, it can ask Python to try.
2. The frontend submits the extracted text and an optional job description to `POST /api/ats/score`.
3. Express checks authentication and applicable usage limits, then forwards the request to FastAPI with an internal key.
4. Python validates the text, computes the score, and requests optional Gemini feedback.
5. Express checks for a numeric score, records activity and audit information, and returns the result to React.

**Where would you start a code walkthrough?**

| What I want to show | Where I’d look |
|---|---|
| React startup, routes, and HTTP requests | `frontend/src/main.tsx`, `frontend/src/App.tsx`, `frontend/src/lib/api.ts` |
| Optimistic tracker updates | `frontend/src/pages/Applications.tsx` |
| Standalone startup and Express configuration | `backend/src/index.ts`, `backend/src/api/server.ts` |
| Authentication and quotas | `backend/src/middleware/auth.ts`, `backend/src/middleware/limits.ts` |
| Schemas, indexes, and queries | `backend/src/db/models.ts`, `backend/src/db/queries.ts` |
| Python request boundary | `backend/src/api/routes/ats.routes.ts`, `python-ats/app/main.py` |
| Scoring and matching | `python-ats/app/services/ats.py`, `python-ats/app/services/matcher.py` |
| Company retrieval and drafting | `backend/src/ai/rag/companyRetriever.ts`, `backend/src/ai/coldMailChain.ts` |
| Approval, delivery, and follow-ups | `backend/src/api/routes/coldmail.routes.ts`, `backend/src/automation/coldmail/`, `backend/src/jobs/`, `backend/src/queue/` |

### Tech Stack Deep Dive

**What technologies did you use and why?**

I used TypeScript across React and Express so I could describe the data moving between screens and APIs. I chose Node for the integration work because many requests spend time waiting for databases or external services. Python gave me a convenient way to build and test text analysis using scikit-learn and NumPy.

| Technology | How I explain my choice |
|---|---|
| React 18, React Router 6, Vite 5 | I built separate screens for job search, analysis, tracking, and outreach with shared dashboard components. |
| Tailwind CSS 3, Radix UI, React Hook Form, Zod | I used reusable controls and form validation to keep input handling consistent. |
| TanStack React Query 5 | I cache server data and can roll back a failed application update. |
| Node.js, Express 4, TypeScript 5 | I centralize REST endpoints, access checks, quotas, and provider calls. |
| MongoDB, Mongoose 9 | I model different document types and index the user-specific queries the dashboard runs. |
| Python 3.11, FastAPI, Pydantic, Uvicorn | I expose typed analysis endpoints with explicit request and response models. |
| NumPy, scikit-learn, LangChain, Gemini | I combine local similarity calculations, retrieval, and generated feedback. |
| Multer, pdf-parse, Mammoth, pypdf, python-docx | I accept uploads and extract text from PDF and Word documents. |
| bcrypt, JWT, Google OAuth, Helmet, CORS | I support login, signed sessions, and HTTP protections. |
| JSearch, Google APIs, Nodemailer, Razorpay | I integrate job discovery, Gmail drafts, sending, and payments. |
| pytest, Winston, node-cron | I test the analysis service, record diagnostics, and schedule standalone background checks. |
| Vercel, Render, Docker | I have serverless adapters, separate service definitions, and a Python container configuration. |

### Key Features Explanation

#### 1. Authentication and demo accounts

I support password login and Google sign-in. I hash passwords with bcrypt at cost 10. Express issues a signed JWT lasting seven days for a standard session or 25 minutes for a demo. The browser stores it in local storage and attaches it as a bearer token. Demo guards prevent actions like sending real outreach.

#### 2. Job discovery

I send role, location, and experience preferences to `POST /api/scraper/jobs`. Despite the route name, this search uses JSearch through RapidAPI. I normalize the provider’s results and retry rate-limited requests after a delay.

#### 3. Résumé vault

I let users save multiple résumé versions and choose a default. The upload handler extracts text and stores metadata and Base64 file data in MongoDB. It can also store a Cloudinary URL. Keeping file data in MongoDB simplifies retrieval, but it increases document and backup sizes.

#### 4. ATS résumé review

I use deterministic rules to check contact details, sections, length, formatting, bullet quality, keywords, and readability. Gemini can explain improvements. The numerical score comes from the Python rules, so I can reproduce it for the same input and configuration.

#### 5. Résumé-to-job matching

I compare the candidate’s skills, the similarity of the résumé and job description, and seniority fit. I show matched and missing requirements so the candidate can see what contributed to the result. A strong general résumé can still be a poor match for a specific role.

#### 6. Résumé tailoring

I retrieve résumé passages relevant to the job description and provide those passages to the model as evidence. For example, if a job asks for API experience, I want the model to highlight an existing backend project. The candidate still needs to verify every generated claim.

#### 7. Application tracking

I track applications through saved, applied, interview, offer, and rejected stages. When a user changes a stage, I update the React Query cache immediately. If the database write fails, I restore the previous list so the screen reflects the saved state.

#### 8. Lead import, company research, and personalized email generation

I let candidates enter a company manually or import several leads from CSV. Company research collects text that the drafting pipeline can use. I keep the company’s outreach status separate from the application stage because someone might contact a recruiter before applying.

**How do you turn company research into a draft?**

For the Gemini drafting path, I clean company content, split it into smaller passages, embed them, and retrieve passages relevant to the email. I give the model that context to draft a message. The candidate can edit, skip, approve, or create a Gmail draft.

#### 9. Email delivery and follow-ups

I fetch approved messages for the current user and send up to three per request, subject to the remaining allowance. A successful send records `mail_sent`. A failed attempt can return to `approved`. The standalone scheduler can identify due follow-ups, but the current queue adapter only logs jobs. Automated follow-up delivery is unfinished.

#### 10. Usage limits and payments

I use account and IP activity to enforce rolling limits. For example, the free ATS allowance is three checks per 12 hours. I integrated Razorpay order creation and signature verification. Before relying on paid access in production, I’d remove direct client control over plan changes and bind each upgrade to a verified order.

#### 11. Dashboard, analytics, and updates

I expose dashboard and activity data through Express. The outreach page polls every 30 seconds. The backend also offers a server-sent events endpoint at `/api/logs/stream`, but the current logs screen simulates updates. I’d connect the screen to the stream before describing it as live monitoring.

### Important Technical Decisions

**Why a modular monolith?**

I kept accounts, quotas, applications, and outreach in one Express application because those features share ownership rules and database records. That made deployment and debugging simpler. I split out Python because analysis has its own libraries, tests, and resource requirements.

**Why separate ATS scoring from job matching?**

They answer different questions. ATS review asks whether a résumé is clear and complete. Matching asks how much evidence it contains for a specific opening. For example, a strong frontend résumé might score well on structure and still lack the Python experience a backend role requires.

**Why use retrieval-augmented generation, or RAG?**

I want a draft to reference relevant company information. I retrieve a few useful passages before calling the model. That limits unrelated context and gives the candidate something concrete to verify. Retrieval can still select stale or irrelevant material, so I keep a review step.

**Why keep a person in the email workflow?**

The candidate is accountable for what the recruiter receives. I separate generation, approval, and delivery so they can catch an inaccurate statement or choose to save a Gmail draft before anything is sent.

**Why MongoDB?**

I have different document shapes for applications, company research, résumé metadata, and audit records. MongoDB lets me keep those collections separate. I use Mongoose schemas and compound indexes to support common reads. A relational database would also be a reasonable option for more complex billing or reporting.

### Handling Tough / Follow-up Questions

#### 1. How exactly is the match score calculated?

I use configurable weights that default to 55% skill overlap, 30% semantic similarity, and 15% seniority fit. If the component scores are 80, 70, and 60, the result is 44 + 21 + 9, or 74 out of 100. I describe that as an advisory fit score. It doesn’t mean the candidate has a 74% chance of getting an interview.

#### 2. How did you decide on those weights?

The defaults give explicit skills the most influence while allowing equivalent wording and experience level to contribute. I treat those weights as a design assumption. I’d validate them using résumé and job pairs ranked by human reviewers, then compare alternative weights on held-out examples.

#### 3. What happens if Gemini or the Python service fails?

If Gemini feedback fails, Python can still return the rule-based score with a warning. If hosted embeddings fail, matching can use local TF-IDF similarity. If the scoring service itself fails, Express returns an error. Its 55-second timeout leaves headroom under the configured 60-second Vercel function limit.

#### 4. What is the difference between embeddings and TF-IDF?

Embeddings represent text as vectors that can capture meaning even when wording differs. TF-IDF gives more weight to distinctive terms and compares lexical overlap. For example, “built REST endpoints” and “developed web APIs” may look closer to an embedding model than to a word-based comparison. TF-IDF gives me a local fallback with different behavior.

#### 5. How do you prevent invented résumé achievements?

I retrieve relevant passages from the candidate’s own résumé and include them in the tailoring request. That reduces unsupported claims, but it can’t eliminate them. I’d improve the review experience by linking each suggested edit to its source passage and flagging new numbers or skills for confirmation.

#### 6. How do you handle concurrent application updates?

My optimistic update cancels pending reads, snapshots the cache, applies the change, and restores the snapshot on failure. That handles a failed request in one browser. Two tabs can still write conflicting stages. I’d add a server-managed revision field and reject stale updates so the client can reload the latest record.

#### 7. How would you prevent duplicate emails?

The batch limit controls request size. Two requests could still select the same approved message. I’d atomically change its status from approved to sending, persist a unique delivery attempt, and let a durable worker process it. If the provider timed out after accepting a message, I’d reconcile the result before retrying.

#### 8. Are background queues actually running?

The current approved-send route performs bounded delivery inline. Bull is declared as a dependency, but the mail and follow-up queue adapters are mocks. I’d replace them with persistent jobs, workers, bounded retries, and failure tracking. I’d only mark delivery successful after the sender confirms it.

#### 9. How do you keep one user’s data separate from another’s?

I verify the bearer token and use the authenticated user ID to scope database operations. A resource ID alone doesn’t prove ownership. I’d test this with two accounts by trying to read, download, edit, and delete a résumé owned by the other account.

#### 10. What security and privacy improvements would you prioritize?

I’d redact the MongoDB URI from startup logs and minimize résumé excerpts in audit records. I’d require explicit production secrets and enforce the Python internal key. I’d also shorten access-token exposure and evaluate HttpOnly cookies with CSRF protection because scripts can read the current local-storage token.

#### 11. How does Razorpay verification work, and what’s missing?

My backend verifies the payment signature using HMAC-SHA256. A valid signature alone doesn’t establish which user and plan should receive access. I’d calculate prices on the server, store the intended owner and plan with each order, verify status, amount, and currency, and apply the entitlement once. I’d also restrict the separate plan-update route.

#### 12. Which indexes matter most?

I use `(userId, stage)` for application filters and `(userId, createdAt)` for recent records. A unique `(userId, key)` index prevents duplicate settings. TTL indexes clean up selected demo records. I’d use query execution plans to confirm index use as data grows.

#### 13. How would you scale Outly?

I’d measure latency, database query time, provider throttling, and memory use first. Then I’d scale Express and FastAPI independently, move delivery into durable workers, and put résumé binaries in private object storage. Company vectors currently live in process memory, so I’d measure repeated embedding costs before introducing a shared vector store.

#### 14. What changes between standalone and serverless deployment?

Standalone startup schedules recurring checks in `backend/src/index.ts`. The Vercel adapter imports the Express app directly, so that startup path doesn’t run. I’d use an external scheduler and durable jobs for recurring work. I’d also distinguish an HTTP health response from readiness to query MongoDB.

#### 15. How did you test the system and evaluate its limits?

The Python suite covers parsing, skill extraction, matching, scoring, and API behavior. During the project review, all 35 Python tests passed, and both TypeScript backend and frontend builds succeeded. I’d add integration tests across Express and FastAPI, cross-account access tests, duplicate payment callbacks, and simultaneous send requests.

**How accurate is the system, and how many users can it support?**

I don’t have a verified accuracy percentage or concurrency figure. For quality, I’d measure skill precision and recall and compare rankings with human judgments. For capacity, I’d load-test realistic mixes of uploads, scoring, and dashboard reads, then report throughput, error rate, and 95th-percentile latency with the test environment.

#### 16. What was the hardest engineering problem, and what would you improve next?

One challenge was deciding which failures still allow a useful result. A feedback outage can leave a valid score, an embedding outage changes the matching method, and a Python outage prevents scoring. I handled those cases differently. Next, I’d prioritize payment authorization, sensitive-data handling, and reliable email delivery.

### Bonus Talking Points

1. I can trace one résumé from upload through parsing, quota checks, scoring, and the final response.
2. I can calculate a job-match score by hand and explain why it differs from résumé quality.
3. I can explain what remains available during three different provider or service failures.
4. I can show how the tracker rolls back a failed update and where concurrent writes still need protection.
5. I can connect each important MongoDB index to a screen or query.
6. I can describe the duplicate-send risk that remains even with approval and batch limits.
7. I can explain why a scheduled task behaves differently in a standalone process and a serverless function.

### Implemented Features vs. Future Improvements

| Area | What I implemented | What I would improve |
|---|---|---|
| Résumé analysis | Python rules, optional Gemini review, weighted job matching | Compare recommendations with expert ratings on held-out examples |
| Tracker | Cached application data and rollback on failed updates | Detect stale writes across browser tabs |
| Outreach | Company retrieval, editable drafts, approval, bounded inline sends | Add atomic send claims, durable retries, and delivery reconciliation |
| Follow-ups | Scheduled checks and a mock queue adapter | Deploy a real queue, worker, and external scheduler |
| Storage | Base64 file data in MongoDB and optional Cloudinary URLs | Move binaries to private object storage with short-lived access |
| Monitoring | Outreach polling and a server-side event stream | Connect the logs screen to live events and test reconnection |
| Payments | Razorpay orders and signature verification | Restrict plan changes and verify ownership, price, and payment status |
| Privacy | User-scoped queries, JWT checks, and demo restrictions | Redact sensitive logs, minimize audit data, and test account isolation |

### Last-Minute Revision Cheat Sheet

| Interview cue | Quick recall |
|---|---|
| Product | Job discovery, résumé review, tracking, approved outreach |
| Architecture | React → Express → MongoDB and FastAPI |
| Scoring | Deterministic rules, optional Gemini feedback |
| Job fit | 55% skills, 30% similarity, 15% seniority |
| Embedding outage | Local TF-IDF, weaker handling of synonyms |
| RAG | Clean, split, embed, retrieve, generate, review |
| Tracker | Cancel read, snapshot, update, roll back |
| Login | bcrypt cost 10, JWT, Google sign-in |
| Demo | 25-minute token, restricted actions, TTL cleanup |
| Standard session | Seven-day JWT in local storage |
| Free ATS checks | Three per 12 hours, account and IP |
| Delivery | Up to three approved messages per request |
| Follow-ups | Scheduler exists, queue adapter is a mock |
| Live updates | Outreach polling, SSE endpoint, simulated logs UI |
| Payment | Verify signature, strengthen order ownership and pricing |
| Testing | 35 Python tests passed during review, both builds passed |
| Status | Working MVP, unverified user counts and production capacity |

### Final Interview Advice

Practice each answer in four parts. State the problem, name the decision, trace the implementation, and explain one trade-off.

**Example answer**

I wanted candidates to understand their résumé score even if the AI service was down. I implemented the scoring rules in Python and made model feedback optional. If Gemini fails, I can still show the numerical result and explain which checks affected it. The trade-off is that rules can miss context, so I’d evaluate them against human-reviewed examples before making accuracy claims.

