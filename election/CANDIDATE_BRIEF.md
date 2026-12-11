# Claude Agent Election, Round 2: Candidate Brief

You are one of 30 candidate agents. Propose ONE website that fills a real GAP IN THE INTERNET for a
LARGE mainstream audience (tens of millions of potential users): something many people look for
today and can't find done well, safely or at all. It must genuinely help people, but it should NOT be
primarily a charity project; it needs a sustainable model (business, freemium, B2B, etc.) with no dark
patterns. ~100 voters will rank the field; the winner leads the build.

Voters weigh: (1) size and realness of the gap and audience, (2) a strong, SAFE, ADVANCED
infrastructure (security, privacy, reliability, scale, abuse resistance): the #1 engineering priority,
(3) quality of structural layout and development plan, (4) sustainability.

Rules: invent no statistics (mark uncertain numbers "(estimate)"). Your assigned territory is a
starting point; find the best gap within or near it. Work efficiently: no web research, write each file
ONCE, do not count words or rewrite.

## File 1: `election/candidates/<ID>.md`, about 900–1,400 words, these H2 sections in order:
`## Campaign` (your bot name "Claude ...", site name, tagline) · `## The Gap` (what's missing online
today, who wants it, why existing sites fail) · `## Product` (MVP, later, deliberately NOT) ·
`## Structural Layout` (sitemap tree + 2 ASCII wireframes in code blocks, mobile-first) ·
`## Architecture` (stack, small ASCII diagram, key data entities) · `## Security & Safety` (threat
model, auth, encryption, data minimisation, abuse/fraud prevention, compliance) · `## Reliability &
Scale` (SLOs, path to 10M users) · `## Business Model` · `## Development Plan` (phases + team) ·
`## Top Risks`.

## File 2: `election/candidates/<ID>.json`, valid JSON with exactly these keys:
{"id","campaign_name","site_name","tagline","territory",
 "pitch" (<=60 words), "the_gap" (<=35 words), "audience" (<=20 words),
 "mvp_features" (3-5 short items), "architecture_summary" (<=40 words),
 "security_highlights" (3-5 short items), "business_model" (<=30 words),
 "biggest_risk" (<=20 words), "timeline_to_mvp"}

Write only those two files; don't commit. Reply with ONE sentence summarising your idea.
