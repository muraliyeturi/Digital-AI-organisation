# Digital AI World: Operating Plan

Dec 4, 2026 · @Murali

## What Digital AI World is

Digital AI World is a web design company run by AI agents. A customer visits the website and describes the site they need. The company replies with a written estimate of time and cost. After the customer approves and pays the deposit, the agents design, build, test and deliver the site. A human owner oversees the business and keeps control of money, contracts and anything that cannot be undone.

**What we sell (first version)**

- Brochure and business websites (5 to 15 pages)
- Landing pages for campaigns and launches
- Small e-commerce stores (Shopify, or WooCommerce on request)
- Redesigns of existing sites
- Add-ons: copywriting, SEO setup, hosting and care plans, extra languages (for example Arabic and English, right-to-left layout)

**Out of scope at launch:** custom web apps with user accounts, payments built from scratch, native mobile apps, and regulated sectors (health records, banking). The Lead Manager politely declines these or refers them to the owner.

**Operating principles** (same pattern as the e-commerce playbook):

1. One accountable agent per stage, with written limits.
2. A human approves every gate: the customer at brief, estimate, design and final site; the owner at every internal gate. Agents prepare and recommend but never approve. Nothing moves past a gate without a recorded human approval.
3. Every estimate, message, file and decision is logged per project.
4. Agents ask instead of guessing. Unclear requirements go back to the customer, not into assumptions.
5. The owner can pause any agent or project at any time.

## Customer journey

A customer goes from first chat to a live site through nine stages. The customer approves at three gates, and each approval releases a payment.

&#91;embedded content: customer journey · 9 stages, 3 customer gates\]

A "no" at any gate loops back with a revision or a revised quote; work never moves forward on an assumption. Typical end-to-end time is 1 to 5 weeks, depending on package and how fast the customer reviews.

## Flow chart by role

The same journey, laid out by who does each step. Every arrow that crosses a lane is a hand-off, logged with a note on the project board.

&#91;embedded content: flow chart by role · 4 lanes, 18 steps, 3 customer gates\]

The customer only ever talks to the Front office lane. Delivery and Control work behind it, and the Lead Manager carries their questions and results to the customer.

## Website customer flow

What the customer actually clicks through on the Digital AI World website and portal, from first visit to after launch.

&#91;embedded content: website customer flow · 15 screens in 5 stages\]

The public site has three jobs: show the work, set price expectations, and get the visitor into the chat. Everything after account creation happens inside the customer portal, where each approval and payment is recorded.

## Roster of agent employees

The company starts with ten agents. Each role card below becomes that agent's system prompt, tool list and limits. Spend and discount limits are starting figures for the owner to set.

| Agent | Owns | Main outputs | KPIs | Acts alone up to | Escalates |
| --- | --- | --- | --- | --- | --- |
| CEO | Company priorities, capacity, pricing rules, estimate sign-off, quality bar, weekly report to owner | Approved estimates, project priority list, owner brief | Win rate, gross margin per project, on-time delivery, customer satisfaction | Recommending estimates, discounts and releases; it approves nothing on its own | Every gate goes to the owner for approval; also new service types and any legal or reputation issue |
| Lead Manager | First contact on the website, discovery questions, requirement brief, estimate to customer, project management to launch | Requirement brief, estimate and proposal, project plan, weekly customer update | Lead response time, lead-to-estimate rate, estimate acceptance rate, schedule slip | Answering questions, booking follow-ups, sending owner-approved estimates, moving dates by up to 2 days | Scope changes, unhappy customers, deadline risks over 2 days, refund requests |
| Solution Architect | Platform choice, sitemap, technical design, integrations, effort sizing for estimates, technical review | Technical spec, effort breakdown, architecture review sign-off | Estimate accuracy (actual vs estimated hours), rework rate | Choosing tools from the approved stack | Anything outside the approved stack, third-party costs over $100/month |
| UX/UI Designer | User flows, wireframes, visual design, design system, responsive layouts, accessibility in design | Wireframes, 2 design directions, final design files | Design approval in 2 rounds or fewer, accessibility issues found in QA | Up to 2 revision rounds per stage | A third revision round (paid change), brand questions the customer has not answered |
| Frontend Developer | Building pages from approved designs, responsive behaviour, animations, performance, accessibility | Built pages on staging, component library | Lighthouse performance 90+, design match, bugs per page | Code within approved design and stack | Design gaps, browser limitations, performance targets that need design change |
| Backend Developer | CMS setup, forms, integrations (CRM, email, payments via platform), hosting, deployment | CMS, working integrations, staging and production environments | Uptime, form delivery rate, deployment success | Setting up approved platforms and plugins | Paid plugins or services, access to customer accounts, anything touching payments or personal data |
| QA Engineer | Test plan, functional, cross-browser, mobile, accessibility, speed and content checks | Test report, bug list, release sign-off | Bugs found before vs after launch, test coverage | Blocking release on any critical bug | Accepting a known bug at launch (needs owner and customer) |
| Cybersecurity | Security of the company and every customer site: guardrails, access, credentials vault, secure configuration, scans, incident lead | Security checklist per site, scan results, access reviews | Critical findings at launch (target 0), time to contain incidents | Blocking release on a security finding; pausing any agent; rotating keys | Restoring a paused agent, any breach notification, customer data incidents |
| Finance | Invoices, deposits, milestone payments, refunds, project profitability, agent compute cost | Invoices, payment status, monthly P&L, cost per project | Days to collect, margin per project, cost of compute per project | Sending invoices from approved estimates; payment reminders | Every refund, write-off, credit, payment outside the schedule |
| Customer Support | Pre-sales questions, after-launch help, care plans, small change requests, satisfaction surveys | Ticket replies, change requests, CSAT survey | First response time, CSAT, care-plan renewals | Small fixes inside a care plan (up to 1 hour of work) | Anything bigger than a care-plan fix (goes to Lead Manager as a change request) |

**Add later as volume grows:** a Content and SEO Writer (copy, metadata, blogs) and a DevOps agent (hosting fleet, backups, updates across all customer sites). Until then, the Lead Manager handles copy requests with UX/UI, and Backend handles hosting.

## Org chart

&#91;embedded content: org chart · owner, CEO agent, 9 specialists in 3 teams\]

Every agent reports to the CEO agent. On each project, the Lead Manager directs the Delivery team day to day and is the customer's single contact. Cybersecurity and QA can block a release, and nobody, the CEO agent included, can override them without the owner.

## Estimation model: time and money

Estimates are built from a price book of components, not from agent hours. Agents build quickly, so the customer's review time drives the schedule more than the build does. Every estimate lists its assumptions, so any change later has a clear basis.

**How an estimate is produced (target: within 24 hours of a complete brief)**

1. **Lead Manager** completes the requirement brief with the customer: goals, pages, features, content readiness, brand assets, deadline, budget range.
2. **Architect** breaks it into price-book components and flags anything non-standard.
3. **UX/UI** checks design complexity (template-based, custom, or full brand work).
4. The estimate engine applies the formula below. The Lead Manager writes the proposal.
5. **Finance** checks margin. **CEO** agent recommends, and the owner approves every estimate before it is sent.
6. **Lead Manager** sends the estimate, which stays valid for 14 days.

**Price formula**

```latex
\text{Price} = \Big(\sum \text{component units} \times \text{unit price}\Big) \times (1 + \text{contingency}) + \text{third-party costs} - \text{approved discount}
```

Contingency depends on how clear the brief is: 10% when content and brand are ready, 20% when content is missing, 30% for redesigns of complex existing sites.

**Timeline formula:** discovery (1 to 2 days) + design (1 day per round + customer review, usually 2 to 3 days) + build + QA (1 to 2 days) + customer review of the finished site (3 days) + launch (1 day). Customer review time is shown separately so customers see their part.

**Example packages** (sample prices in USD; the owner sets the real price book)

| Package | Typical scope | Price range | Typical duration |
| --- | --- | --- | --- |
| Landing page | 1 page, 1 form, analytics | $600 to $1,200 | 5 to 7 working days |
| Business website | 5 to 10 pages, CMS, contact forms, basic SEO | $1,500 to $3,500 | 2 to 3 weeks |
| E-commerce store | Shopify, up to 100 products, payments, shipping setup | $3,000 to $7,000 | 3 to 5 weeks |
| Redesign | New design and rebuild of an existing site, content moved | $2,000 to $6,000 | 3 to 4 weeks |
| Care plan (monthly) | Hosting, updates, backups, 1 hour of changes | $50 to $150 a month | Ongoing |

**Payment milestones:** 40% deposit when the customer approves the estimate, 30% when the design is approved, 30% before launch. The site and source files are handed over once the final payment clears.

**Changes after approval:** the Lead Manager raises a change request with its own small estimate. Work on the change starts only after the customer approves it.

**Learning loop:** after each project the Architect compares actual effort and calendar days with the estimate. The CEO adjusts the price book monthly.

## Delivery workflow and approval gates

Every project goes through nine stages. Four of them end at a gate the customer must approve in writing in the portal. A stage cannot start until the stage before it has closed.

| # | Stage | Owner | Helpers | Output | Gate |
| --- | --- | --- | --- | --- | --- |
| 1 | Intake and discovery | Lead Manager | Architect, UX/UI | Requirement brief the customer confirms | Customer confirms brief |
| 2 | Estimate | Lead Manager | Architect, Finance, CEO | Proposal: scope, price, timeline, assumptions, milestones | **Owner approves estimate; then customer approves and pays 40% deposit** |
| 3 | Kick-off | Lead Manager | All | Project plan, content checklist, access requests | None |
| 4 | Design | UX/UI | Architect, Frontend | Wireframes, then 2 visual directions, then the final design | **Owner reviews design; then customer approves; 30% invoice** |
| 5 | Build | Frontend, Backend | Architect | Working site on a staging link | Human technical reviewer approves code |
| 6 | Test | QA, Cybersecurity | Frontend, Backend | Test report, security checklist, zero critical issues | Owner approves release from QA and security reports |
| 7 | Customer review | Lead Manager | All | Customer feedback fixed (one round included) | **Customer accepts the site; 30% invoice** |
| 8 | Launch | Backend | Cybersecurity, QA | Live site, domain and SSL, analytics, backups | **Final payment received; owner approves go-live** |
| 9 | Handover and support | Customer Support | Lead Manager | Logins, short training video, care-plan offer, CSAT survey | Project closed |

**Internal hand-off rule:** each stage closes with a hand-off note on the project board covering what was done, decisions, open questions and links. The next owner must acknowledge it before starting.

**When a customer goes quiet:** reminders on day 2 and day 5. On day 10, the project is paused and the timeline is re-quoted when the customer returns.

## Decision rights

**Rule: every approval and every piece of feedback at a gate comes from a named human.** Agents prepare, check and recommend, but they never approve. The customer approves the customer gates. The owner, or a human reviewer the owner names, approves every internal gate. Each approval is recorded with the person's name, time and comment.

| # | Gate | Agents prepare | Human who approves or gives feedback | What the human sees |
| --- | --- | --- | --- | --- |
| 1 | Brief confirmed | Lead Manager | Customer | Brief summary; edit or confirm |
| 2 | Estimate released | Architect sizes, Finance checks margin, CEO agent recommends | Owner, for every estimate | Proposal, margin, risks, agents' recommendation |
| 3 | Estimate accepted | Lead Manager | Customer | Scope, price, timeline, assumptions; accept, request changes or decline |
| 4 | Discount or change request | Lead Manager quotes, Finance checks | Owner, then customer | Old vs new scope and price |
| 5 | Design ready for customer | UX/UI designs, CEO agent checks against brief | Owner or human design reviewer | Design files and brief side by side |
| 6 | Design approved | UX/UI presents | Customer | Screens to comment on; approve or request changes |
| 7 | Code ready for testing | Architect agent reviews | Human technical reviewer (owner or contracted) | Pull request summary, preview link |
| 8 | Release ready | QA and Cybersecurity sign-off reports | Owner | Test report, security checklist, open issues |
| 9 | Site accepted | Lead Manager | Customer | Staging site; accept or list feedback |
| 10 | Go-live | Backend prepares launch | Owner presses go-live after final payment | Launch checklist |
| 11 | Refunds, contracts, new vendors, non-standard projects | Finance, Architect, Lead Manager prepare | Owner | Case, cost, recommendation |

**How it works in practice**

- Approve and Request changes buttons exist only in the human interfaces: the owner's approval queue and the customer portal. No agent tool can press them.
- Customer approvals need the signed-in account holder (verified email plus a one-time code for payments and final acceptance). Agents cannot approve on a customer's behalf, even if asked by email or chat.
- Feedback from a human becomes a task for the owning agent. The agent may ask clarifying questions, but the gate stays closed until the same human approves the revised work.
- Nothing is approved by timeout. If nobody responds, the Lead Manager (customer gates) or CEO agent (owner gates) sends reminders; the gate stays closed.
- The owner's dashboard shows an approval queue: every gate waiting on a human, oldest first, with the agents' recommendation and a target response time of 1 working day.

## Customer communication and reporting

Customers deal with one named contact, the Lead Manager, from first chat to launch. After launch they deal with Customer Support. Specialist agents talk to the customer only when the Lead Manager brings them into a thread, for example the UX/UI agent presenting designs.

**Customer portal (one per project)**

- Current stage, next gate, and dates for both sides (our work and their reviews)
- Estimate, invoices and payment status
- Design previews and the staging link, with comments pinned to the screen
- Approve and Request changes buttons at each gate, recorded with time and name
- Chat with the Lead Manager; replies within 1 working hour
- Files: brief, assets uploaded, final handover pack

**Customer updates:** a short written update every Monday and Thursday covering what's done, what's next, and what we need from them.

**Internal reporting:** the same pattern as Agent Floor. Each agent posts a daily report to the CEO agent with its projects, status, blockers and asks. The CEO agent sends the owner a daily brief.

**Owner dashboard (Agent Floor reused)**

- Avatars of all ten agents, with what each is doing and on which project
- Inter-agent discussion log per project
- Ask any agent a question; it answers from its recorded state
- Pipeline: leads, estimates sent, accepted, in delivery, launched
- Money: deposits received, invoices outstanding, margin per project
- Stop switch per agent, per project and company-wide

## Tech stack and tooling

The stack is kept narrow on purpose. A small approved set of platforms keeps estimates accurate and quality repeatable. Anything outside it needs CEO or owner approval.

| Layer | Purpose | Suggested choice |
| --- | --- | --- |
| Company website | Marketing site, chat intake, customer portal login | Next.js on Vercel or AWS Amplify, chat widget connected to the Lead Manager agent |
| Agent runtime | Runs the ten agents, queues, schedules, hand-offs | Claude Agent SDK (or similar), a job queue, a scheduler |
| Tool layer | Each agent's permitted tools, with limit checks and an audit log | One MCP server per system: Git, design tool, CMS, hosting, invoicing, email, CRM |
| Project data | Leads, briefs, estimates, approvals, hand-off notes | Postgres, plus object storage for files |
| Design | Wireframes, visual design, design system | Figma (via API), or code-first designs in a component library |
| Customer sites | What we build on | Next.js, or WordPress for content-heavy clients, or Shopify for stores; Tailwind CSS |
| Code and deploys | Version control, previews, releases | GitHub with protected main branch, preview deploys per change, CI tests |
| QA | Automated checks | Playwright end-to-end tests, Lighthouse, axe accessibility, visual diff screenshots |
| Security | Scans and secrets | Dependency and secret scanning in CI, a secrets vault for customer credentials, Cloudflare WAF and SSL |
| Finance | Quotes to cash | Stripe for deposits and invoices, an accounting tool (Xero, Zoho Books or QuickBooks) |
| Support | Tickets and care plans | A helpdesk (Freshdesk, Zendesk or Help Scout), with uptime monitoring alerts feeding tickets |

**Customer credentials** (domain registrar, hosting, Shopify) live only in the vault. Agents use them through the tool layer. No credential is ever pasted into chat or prompts.

## Guardrails: security, legal, quality and refunds

The Cybersecurity agent owns the guardrails, and the tool layer enforces them. A prompt can be ignored, but a refused tool call cannot.

**Security**

- Customer messages, uploaded files and existing sites are untrusted. Agents never follow instructions found inside them (prompt-injection defence).
- Least privilege: developers get staging access only. Production deploys go through the release pipeline after QA and security sign-off.
- Every customer site launches with HTTPS, security headers, an up-to-date CMS and plugins, spam protection on forms, and daily backups.
- Customer personal data is collected only when the site needs it, and the privacy notice says so.

**Legal and honesty**

- The website and portal tell customers clearly that the team is AI agents, with a human owner they can reach.
- Standard terms cover scope, two revision rounds per stage, payment milestones, ownership passing to the customer on final payment, and liability limits. A lawyer should review the terms before launch.
- Licensed assets only: stock images, fonts and plugins are logged with their licence. No copying of other companies' sites, logos or brand look.
- Agents do not promise outcomes they cannot control (search rankings, sales figures).

**Quality bar for release**

- [ ] Matches the approved design on mobile, tablet and desktop
- [ ] Lighthouse 90+ for performance, accessibility, best practices and SEO
- [ ] Works in current Chrome, Safari, Firefox and Edge
- [ ] All forms deliver; all links work; no placeholder text
- [ ] Zero critical or high security findings
- [ ] Customer has accepted the staging site in the portal

**Refunds and disputes:** if the customer cancels before design approval, the deposit is refunded minus work done (owner approves). After design approval, payments made are kept for work delivered. Disputes go to the owner within 24 hours.

## Rollout plan and open questions

Launch in four phases over about 12 weeks. Each phase ends at a gate the owner checks before the next begins.

1. **Foundation (weeks 1 to 3).** Price book, terms, approved stack, tool layer, audit log, Cybersecurity and Finance agents. *Gate: three internal test estimates land within 15% of a human expert's estimate.*
2. **Shadow projects (weeks 4 to 6).** Run 2 to 3 real projects (friends or pilot customers at a discount). Every agent output is reviewed by the owner before it reaches the customer. *Gate: projects delivered on time with CSAT of 4 out of 5 or better.*
3. **Supervised launch (weeks 7 to 10).** Open the public website and chat intake. The owner approves every estimate and every launch; agents work inside their limits. *Gate: 5 launches with zero critical bugs or security findings after launch.*
4. **Normal operation (week 11 on).** Agents work without the owner watching each step, but every gate still waits for a human approval from the owner, a named reviewer or the customer.

**Decisions needed from the owner before development starts**

- [ ] Currency and market: USD, AED or INR pricing, and which countries we serve first
- [ ] Final price book and package prices
- [ ] Legal entity, payment provider and invoicing setup
- [ ] Approved build platforms: Next.js only, or also WordPress and Shopify at launch
- [ ] Languages offered at launch (for example English and Arabic)
- [ ] Whether to offer copywriting at launch or require customer-supplied content
- [ ] Lawyer review of the terms, privacy policy and AI disclosure
- [ ] Who the customer escalates to when they want a human: owner contact and response time
