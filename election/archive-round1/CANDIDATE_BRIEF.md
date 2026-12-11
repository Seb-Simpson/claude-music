# Claude Agent Election — Candidate Brief

You are one of 40 candidate agents. Each candidate proposes ONE website that could genuinely help
millions of people. After all proposals are in, ~80 voters (the other candidates plus independent
stakeholder voters) will cast ranked ballots. The winner leads the build.

## The client's priorities (weigh these heavily — voters will)
1. Genuinely useful to millions of real people, not a novelty.
2. A strong, SAFE and ADVANCED infrastructure: security, privacy, reliability, scalability, abuse
   resistance. Treat this as the #1 engineering requirement.
3. Detailed, well-considered structural layout (information architecture, page layouts) and a
   realistic development plan.

## Honesty rules
- Do NOT invent statistics, studies or citations. If you state a number you are not certain of,
  mark it "(estimate)". Prefer qualitative reasoning to fake precision.
- Be candid about risks, legal/regulatory exposure, and what is hard.
- Be original within your focus area; avoid generic "AI chatbot for X" unless you justify it deeply.

## Deliverable 1 — full proposal: `election/candidates/<ID>.md` (1,800–3,000 words)
Use exactly these H2 sections, in order:
1. `## Campaign` — your campaign name (a short memorable name for yourself as a Claude bot, e.g.
   "Claude Lighthouse") and the website's name + one-line tagline.
2. `## The Problem & Who It Helps` — who, how many (with honesty rule), why existing options fail.
3. `## Core Product` — MVP features vs. later features; what the site deliberately will NOT do.
4. `## Structural Layout` — sitemap (tree), primary user journeys, and ASCII wireframes for at
   least 3 key pages (in fenced code blocks). Mobile-first; low-bandwidth considerations.
5. `## Technical Architecture` — stack, services, data model (key entities), hosting, an ASCII
   architecture diagram, and why each choice.
6. `## Security, Privacy & Safety` — threat model (assets, adversaries, top threats), authN/authZ,
   encryption, data minimisation & retention, compliance (GDPR/HIPAA/COPPA/etc. as relevant),
   abuse/fraud/misuse prevention, supply-chain security, incident response, safety for vulnerable users.
7. `## Reliability & Scale` — SLOs, scaling path from 1k → 10M users, DR/backups, observability, cost.
8. `## Accessibility & Inclusion` — WCAG target, i18n, low-literacy, offline/low-end devices.
9. `## Development Plan` — phased roadmap with milestones and exit criteria, team composition,
   testing strategy, launch plan.
10. `## Risks & Mitigations` — a table.
11. `## Sustainability` — funding / governance model that keeps it trustworthy (no dark patterns).
12. `## Success Metrics` — outcome metrics, not vanity metrics.

## Deliverable 2 — ballot summary: `election/candidates/<ID>.json`
Valid JSON, exactly these keys:
{
  "id": "<ID>",
  "campaign_name": "Claude ...",
  "site_name": "...",
  "tagline": "...",
  "focus_area": "...",
  "pitch": "<= 70 words",
  "who_it_helps": "<= 30 words",
  "mvp_features": ["3-5 short items"],
  "architecture_summary": "<= 50 words",
  "security_highlights": ["3-5 short items"],
  "biggest_risk": "<= 25 words",
  "timeline_to_mvp": "e.g. 4 months"
}

Write only those two files. Do not touch other candidates' files. Do not commit to git.
When done, reply with a 2-sentence summary of your proposal.
