# Digital AI World

A web design company run by AI agents, with a human owner who approves every gate. Built from `Digital AI World Operating Plan.md`.

**Stack:** React (Vite) + Tailwind + shadcn-style components · Node 22 + Express 5 · SQLite (`node:sqlite`) · Claude API (mock fallback) · MCP tool server · Stripe (test mode) · Vitest.

## Architecture

```mermaid
flowchart LR
  subgraph Clients["Browser (React SPA)"]
    PUB["Public site + Lead chat"]
    POR["Customer portal"]
    OWN["Owner / reviewer dashboard"]
  end
  MCPC["MCP client (e.g. Claude Code)"]

  subgraph API["Node.js · Express 5"]
    RT["Routes: public · auth · portal · owner"]
    WF["Workflow engine: 9 stages · 11 gates"]
    EST["Estimate engine: price · timeline · margin"]
    JOB[("Job queue (persisted tasks)")]
    AG["10 AI agents (actions)"]
    TL["Tool layer: allow-lists · limits · stop switches · audit"]
    SCH["Scheduler: reminders · updates · reports"]
    MCPS["MCP server (stdio)"]
  end

  DB[("SQLite: projects · gates · invoices · audit")]
  FS[("Uploads volume")]
  CL["Claude API (mock fallback)"]
  STR["Stripe (test mode)"]
  SMTP["SMTP (one-time codes)"]

  PUB & POR & OWN -->|HTTPS + token| RT
  RT -->|human decisions only| WF
  WF --> JOB --> AG
  AG --> EST
  AG -->|every action| TL
  AG -->|write text| CL
  MCPC --> MCPS --> TL
  SCH --> WF
  TL --> DB
  WF --> DB
  RT --> FS
  RT -->|checkout / refund| STR
  STR -->|webhook| RT
  RT --> SMTP
```

```
web/  (React SPA)                      server/ (Express API, serves the built SPA)
 ├─ Public site + Lead chat  ──────►   routes/public   → agents/intake (Lead Manager discovery)
 ├─ Customer portal          ──────►   routes/portal   → domain/workflow.decideGate (customer gates, OTP)
 └─ Owner dashboard          ──────►   routes/owner    → approval queue, Agent Floor, stop switches
                                       domain/workflow   9 stages, 11 gates, decision rights
                                       domain/estimate   price & timeline formulas, margin, change quotes
                                       services/jobs     persisted task queue (blocked when paused)
                                       agents/actions    each agent's stage work → opens gates
                                       agents/llm        Claude call, falls back to deterministic text
                                       tools/registry    TOOL LAYER: allow-lists, limits, audit (no approve tool)
                                       mcp/server        same tool layer exposed over MCP (stdio)
                                       services/scheduler reminders day 2/5, pause day 10, Mon/Thu updates, daily reports
```

**Guardrails are enforced in code, not prompts.** Agents act only through `tools/registry.js`. Every call is checked against the agent's allow-list, its written limits and the stop switches, then audited. No agent tool can approve a gate. `decideGate` accepts only a signed-in human with the right role, and a one-time code where the playbook requires one.

## Flowchart: project journey and approval gates

Diamonds are human decisions. Nothing is approved by timeout, and a "no" loops back with a revision.

```mermaid
flowchart TD
  A([Visitor opens chat]) --> B["Lead Manager: discovery questions"]
  B -->|out of scope| X1([Politely declined, referred to owner])
  B --> C["Account: email + one-time code"]
  C --> D["Lead Manager writes brief"]
  D --> G1{"G1 Customer confirms brief?"}
  G1 -->|changes| D
  G1 -->|yes| E["Architect sizes · UX complexity · Finance margin · CEO recommends"]
  E -->|non-standard| G11{"G11 Owner case"}
  G11 -->|approve| E
  E --> G2{"G2 Owner releases estimate?"}
  G2 -->|changes / discount| E
  G2 -->|yes| G3{"G3 Customer accepts? OTP, valid 14 days"}
  G3 -->|changes| E
  G3 -->|decline| X2([Project closed])
  G3 -->|yes| P1["Pay 40% deposit (Stripe)"]
  P1 --> K["Kick-off: plan, content checklist"]
  K --> DS["UX/UI: wireframes + 2 directions"]
  DS --> G5{"G5 Owner/reviewer: design ready?"}
  G5 -->|changes| DS
  G5 -->|yes| G6{"G6 Customer approves design?"}
  G6 -->|"changes, rounds 1-2"| DS
  G6 -->|"round 3"| G4{"G4 Change request: owner then customer"}
  G4 -->|approved + invoiced| DS
  G6 -->|yes| P2["30% design invoice"]
  P2 --> BLD["Frontend + Backend build on staging"]
  BLD --> G7{"G7 Human code review?"}
  G7 -->|changes| BLD
  G7 -->|yes| QA["QA tests + security scan"]
  QA --> G8{"G8 Owner approves release? zero critical/high"}
  G8 -->|changes| BLD
  G8 -->|yes| G9{"G9 Customer accepts site? OTP"}
  G9 -->|"changes, 1 round"| BLD
  G9 -->|yes| P3["30% final invoice"]
  P3 --> LP["Backend: launch checklist"]
  LP --> G10{"G10 Owner go-live? final payment received"}
  G10 -->|yes| LIVE["Production deploy"]
  LIVE --> H["Support: handover pack, care-plan offer, CSAT"]
  H --> Z([Project closed])
```

### By role (hand-offs)

```mermaid
sequenceDiagram
  actor Cu as Customer
  participant LM as Lead Manager
  participant DL as Delivery (Architect, UX, Frontend, Backend)
  participant CT as Control (CEO, QA, Security, Finance)
  actor Ow as Owner / reviewer
  Cu->>LM: Chat, describe site
  LM->>Cu: Brief to confirm (G1)
  Cu->>LM: Confirm
  LM->>DL: Hand-off, size the estimate
  DL->>CT: Components, margin check, recommendation
  CT->>Ow: Estimate for approval (G2)
  Ow->>LM: Approved
  LM->>Cu: Estimate (G3) + 40% deposit
  DL->>Ow: Design for review (G5)
  LM->>Cu: Design to approve (G6) + 30% invoice
  DL->>Ow: Code review (G7)
  CT->>Ow: QA + security reports (G8)
  LM->>Cu: Staging site to accept (G9) + 30% invoice
  Ow->>DL: Go-live (G10) after final payment
  CT->>Cu: Handover, support, CSAT
```

## Use cases

```mermaid
flowchart LR
  V(["Visitor"])
  Cu(["Customer"])
  Ow(["Owner"])
  Rv(["Reviewer"])
  Ag(["AI agents"])
  Sc(["Scheduler"])

  V --- U1(["Browse packages and pricing in USD/AED/INR"])
  V --- U2(["Chat with Lead Manager, ask questions"])
  V --- U3(["Create account with one-time code"])

  Cu --- U4(["Confirm or edit brief"])
  Cu --- U5(["Accept, change or decline estimate"])
  Cu --- U6(["Pay milestones by Stripe with OTP"])
  Cu --- U7(["Review designs, pin comments, pick direction"])
  Cu --- U8(["Accept staging site"])
  Cu --- U9(["Chat, upload files, request changes"])
  Cu --- U10(["Cancel or request refund"])
  Cu --- U11(["Support tickets, CSAT"])

  Ow --- U12(["Approval queue: approve, request changes, decline"])
  Ow --- U13(["Agent Floor: status, discussion, ask an agent"])
  Ow --- U14(["Pipeline and money: margins"])
  Ow --- U15(["Stop switches: agent, project, company"])
  Ow --- U16(["Edit price book and FX, add reviewers"])

  Rv --- U17(["Approve design and code gates"])

  Ag --- U18(["Prepare brief, estimate, design, build, tests, launch"])
  Ag --- U19(["Use tools within limits, audited"])

  Sc --- U20(["Reminders day 2/5, pause day 10"])
  Sc --- U21(["Mon/Thu updates, daily reports"])
```

## Use-case coverage

| Playbook requirement | Where |
|---|---|
| Chat intake, discovery questions, out-of-scope decline | `agents/intake.js`, `ChatWidget.jsx` |
| Account = verified email + one-time code; OTP for payments & final acceptance | `routes/auth.js`, `GateActions.jsx` |
| 9 stages, 11 gates, human approvals with name/time/comment | `domain/workflow.js` |
| Price formula, contingency 10/20/30%, timeline (customer time shown separately), 14-day validity, USD/AED/INR | `domain/estimate.js` |
| Architect sizes → UX complexity → Finance margin → CEO recommends → owner approves | `estimate.prepare` action |
| 40/30/30 milestones via Stripe; go-live blocked until final payment | `finance.invoice`, `precheck` |
| 2 design rounds, then paid change; 1 site-review round | `onDecision` |
| Change requests (owner, then customer) | `change.quote`/`change.present` |
| QA + Cybersecurity can block release | `test.run`, `release_ready` precheck |
| Hand-off notes acknowledged by next owner | `advanceStage` / `acknowledgeHandoffs` |
| Quiet customer: reminders on day 2 and day 5, pause on day 10, never approve by timeout | `services/scheduler.js` |
| Refunds (deposit minus work done before design approval), non-standard projects → owner | `case.prepare`/`case.execute` |
| Portal: stage, dates (us/you), estimate, invoices, previews with pinned comments, chat, files, tickets, CSAT | `pages/Project.jsx` |
| Owner: approval queue (oldest first), avatars, discussion log, ask-an-agent, pipeline, money, stop switches, price book, reviewers | `pages/Owner.jsx` |
| AI disclosure, terms, licences, no outcome promises | `pages/Legal.jsx`, agent system prompts |
| Prompt-injection defence | customer text wrapped as `<untrusted_data>`; tool layer limits |

## Run locally

```bash
cp .env.example .env          # set APP_SECRET, OWNER_EMAIL/PASSWORD, STRIPE_SECRET_KEY (sk_test_…)
npm install
npm run dev                   # API :4000, web :5173 (proxy)
stripe listen --forward-to localhost:4000/api/stripe/webhook   # optional; the portal also confirms on redirect
```

- Owner/reviewer sign-in: `/staff`. Customers start from the chat on `/`.
- Without `SMTP_URL`, sign-in and approval codes are printed in the server console.
- Without `ANTHROPIC_API_KEY`, agents write deterministic text. With it, they use `CLAUDE_MODEL` (default `claude-opus-5-5`, low effort, with server-side refusal fallback).

## Test

```bash
npm test      # 33 server tests (estimate engine, guardrails, MCP, full 9-stage E2E + edge cases) + 2 web tests
```

## Deploy

```bash
docker compose up -d --build   # builds, runs tests, serves on :4000, SQLite + uploads in the "data" volume
```

Put the container behind HTTPS (for example Cloudflare). Set `APP_URL` to the public URL and add the Stripe webhook endpoint `https://<host>/api/stripe/webhook`. CI (`.github/workflows/ci.yml`) runs the dependency audit, the tests and the build on every push.

## MCP tool server

```json
{ "mcpServers": { "digital-ai-world": { "command": "node", "args": ["server/src/mcp/server.js"], "env": { "APP_SECRET": "…", "DB_PATH": "server/data/app.db" } } } }
```

Each tool takes `{ agent, args }` and passes through the same checks and audit log as the in-app agents.

## Owner decisions still open (from the playbook)

Final price book (editable in the dashboard), legal entity, a lawyer's review of `/legal`, approved build platforms beyond the defaults, languages at launch, and the owner contact for human escalation.
