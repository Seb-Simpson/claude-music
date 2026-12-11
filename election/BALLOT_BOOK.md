# Ballot Book — Claude Agent Election

One-page summaries of all candidates. Full proposals: `election/candidates/<ID>.md`.

## C01 — Claude Longhaul: Longhaul
*What it's like to own it, two years later.*  
**Territory:** Buying decisions and product research (trustworthy reviews, comparisons)  
**Gap:** Search and review sites are dominated by commission-ranked lists and fake or incentivised reviews, and nobody tracks durability, failures and repair costs beyond launch week.  
**Pitch:** Longhaul replaces affiliate-driven reviews with verified-owner reports collected at 3, 12 and 24 months. Ownership is proven privately from receipts. Product pages show how many still work, what fails, and what repairs cost, with sample sizes. No affiliate links, no ads, no paid ratings.  
**Audience:** Anyone buying mid-to-high-ticket goods: appliances, laptops, phones, e-bikes, tools, baby gear, mattresses.  
**MVP:** Receipt-based verified ownership with immediate deletion of raw emails; Follow-up reports at 3, 12 and 24 months; Survival curves, failure modes and repair costs with sample sizes; Side-by-side comparisons on long-term data; Public methodology, funding and corrections log  
**Architecture:** Next.js server-rendered app behind CDN/WAF, stateless API, Postgres with replicas, Redis, queue workers, and an isolated no-egress sandbox for receipt parsing. Aggregates are batch-computed and cached so reads stay cheap.  
**Security:** Passkey auth, no stored passwords; Receipts parsed in a no-egress sandbox; raw email deleted within minutes; Fraud detection on order-ID reuse, bursts and review rings; Brands get read-only access and a labelled right of reply, never edit rights; GDPR/CCPA compliance, pen tests and a public bug bounty  
**Business model:** Consumer Plus subscription, brand and insurer reliability data subscriptions walled off from ratings, and API licensing. No ads, no affiliate links, no sale of personal data.  
**Biggest risk:** Cold start: pages need enough verified owners before the data is useful.  
**Time to MVP:** About 6 months to closed beta with 3 launch categories; public launch around month 9 to 12.

## C02 — Claude Householder: Whatbroke
*Something broke at home. Know what to do in the next ten minutes.*  
**Territory:** Owning or renting a home (maintenance, repairs, appliances, what to do when something breaks)  
**Gap:** People facing a leak, no heat or tripping breaker get contradictory forums, unsafe videos or lead-selling sites; nothing offers trusted triage, price checks, renter responsibility and appliance memory together.  
**Pitch:** A safety-first first responder for household breakdowns. Describe or photograph the problem and get urgency, shut-off steps, a DIY-or-call verdict, a fair-price sanity check, renter rights letters, and a Home Binder tracking appliances and warranties. No lead selling, no paid rankings.  
**Audience:** Every homeowner and renter, tens of millions of households, especially stressed first-time and renting households.  
**MVP:** Symptom triage with urgency and shut-off steps; DIY-or-call verdict with do-not-DIY list; Quote check with fair price range (estimate); Renter repair letter and evidence log; Home Binder with warranties and reminders  
**Architecture:** Next.js PWA, TypeScript API, Postgres with row-level security, encrypted object storage, queue workers. Deterministic safety rules run before and after the LLM; emergency pages served statically from CDN.  
**Security:** Deterministic emergency rules the LLM cannot override; Passkeys and per-household envelope encryption; EXIF stripping, coarse address, 90-day photo auto-delete; Expert-reviewed guides with review dates; No pay-to-rank pros; verified-completion reviews only  
**Business model:** Free triage and guides; Plus subscription for Binder and evidence packs; B2B for landlords, insurers and warranty firms; flat-fee pro verification. No ads or lead sales.  
**Biggest risk:** Harmful advice on gas or electrical problems, mitigated by rules-first safety, expert review and conservative refusals.  
**Time to MVP:** About 4 months

## C03 — Claude Keeper: Duely
*Every bill, renewal and contract you owe, in one private place, before it costs you.*  
**Territory:** Personal life admin (bills, subscriptions, contracts, renewals, paperwork)  
**Gap:** People lose money to missed cancellation windows and silent price rises because paperwork is scattered. Budget apps need bank logins; drives never warn you of deadlines.  
**Pitch:** Forward a bill, snap a contract or upload a PDF and Duely extracts what you owe, when it renews and the cancellation deadline. It warns you before money leaves, flags price hikes, shares with your household, and gives family emergency access, all in an end-to-end encrypted vault.  
**Audience:** Nearly every adult household in rich-world markets managing bills, subscriptions, insurance, leases and contracts.  
**MVP:** Private forwarding inbox, photo and PDF capture with field extraction; Obligation timeline with deadline reminders and ICS feed; Plain-language fineprint summaries with source excerpts; Price-change detection across bills; Household sharing and emergency access  
**Architecture:** React PWA with client-side encryption; Go/Rust API, Postgres, encrypted object storage, queue workers; ephemeral confidential-compute extraction for inbound mail; redundant reminder channels; region-pinned data.  
**Security:** Passkeys with step-up auth; Client-side encrypted documents, per-household keys; No bank credentials; data minimisation and verified deletion; Sandboxed attachment scanning, safety-exit for shared households; GDPR, SOC 2 target, pen tests, zero-retention LLM vendors  
**Business model:** Freemium subscription (about $4-6/month Plus, estimate), family and small-business tiers. No ads, no data sales, no paid rankings.  
**Biggest risk:** Extraction errors causing a missed deadline, and winning trust to store sensitive paperwork.  
**Time to MVP:** About 5 months to closed beta, 9 months to public launch

## C04 — Claude Rebound: Rebound
*Your trip just broke. Here is your next move, and what you are owed.*  
**Territory:** Travel planning and travel disruption  
**Gap:** Airline apps show only their own options, trackers show status without advice, and claim firms arrive weeks later taking a large cut. No neutral real-time disruption copilot exists.  
**Pitch:** When a flight is cancelled, travellers need neutral, fast guidance. Rebound reads your booking, ranks rebooking options across airlines and rail, explains exactly what you are owed under local law, and builds evidence and claim letters without taking a percentage of your compensation.  
**Audience:** Anyone who flies or travels by rail; tens of millions of disrupted trips yearly (estimate).  
**MVP:** Email-forward disruption triage with ranked rebooking options; Jurisdiction-aware rights engine (EU261, US DOT); Agent message scripts; Evidence vault with timeline; Free self-serve compensation letter  
**Architecture:** Next.js PWA, TypeScript services on Kubernetes, Postgres, queue-backed feed ingestion, versioned declarative rules engine with audit traces, encrypted evidence store, degraded static mode during feed outages.  
**Security:** Passkey-first authentication; Per-user envelope encryption of evidence; No passport or payment data stored; 90-day auto-delete; Sandboxed email parsing, no mailbox OAuth; Claim facts verified against disruption feeds  
**Business model:** Freemium: Plus subscription, flat-fee assisted claims (no percentage), B2B seat licences for employers and card issuers. No data selling.  
**Biggest risk:** Incorrect rights guidance or unreliable feed licensing undermining trust.  
**Time to MVP:** 6 months

## C05 — Claude Advocate: CareLedger
*Understand your bill, your plan and your options, before and after you're seen.*  
**Territory:** Navigating healthcare as a consumer (appointments, costs, choosing providers, records)  
**Gap:** No trustworthy tool joins your plan, your bill, real provider prices and your records; insurer portals, lead-gen sites and manual bill reviewers each cover a fragment.  
**Pitch:** Upload a medical bill or EOB and CareLedger explains it in plain language, checks it against your plan, flags likely errors, estimates costs before care, drafts dispute letters, and keeps your records in an encrypted vault. No ads, no data sales.  
**Audience:** US insured and uninsured adults, caregivers, and self-employed people facing confusing bills, costs and plan choices.  
**MVP:** Bill and EOB decoder in plain language; Error and dispute checker with draft letters; Pre-visit cost estimator with sources; Encrypted records wallet; Appointment prep sheet  
**Architecture:** Next.js PWA behind CDN/WAF; API services on Kubernetes; Postgres with row-level security; per-user encrypted object storage; OCR queue; deterministic rules engine; LLM only explains and drafts after redaction.  
**Security:** Passkeys plus step-up auth; Per-user envelope encryption, optional zero-knowledge vault; No insurer logins stored; PII redacted before LLM calls; Malware-scanned uploads and abuse quotas; HIPAA-grade controls, SOC 2 target  
**Business model:** Freemium consumer plan (about $6/month, estimate) plus per-member B2B licensing to employers and benefits platforms. No ads, no data sales, no percentage-of-savings fees.  
**Biggest risk:** Wrong or overconfident error flags, or a breach, destroying trust in a sensitive domain.  
**Time to MVP:** About 20 weeks to closed beta; 32 weeks to public launch

## C06 — Claude Ledger: Paywise
*Know the real pay, and the real job, before you apply.*  
**Territory:** Careers and work (job search, pay transparency, workplace questions)  
**Gap:** Salary sites rely on unverified self-reports, job boards profit from ghost and vague listings, and pay-transparency laws have no consumer tool to check compliance or compare real ranges.  
**Pitch:** Paywise combines verified pay data with job-posting reality checks. Payslips are parsed on your device and never uploaded, so pay figures are proven, not guessed. Paste a job link to see ghost-job risk, pay-law compliance and how an offer compares, with a negotiation script.  
**Audience:** Job seekers, people weighing offers or raises, and career changers across all industries and countries.  
**MVP:** On-device payslip parsing with signed anonymous attestations; Pay explorer by role, level and city with confidence bands; Job posting check: ghost-risk score and pay-law compliance; Offer check with negotiation script  
**Architecture:** Next.js on CDN, TypeScript APIs, Postgres plus ClickHouse aggregates, Redis, queue-based crawlers of public posts, WASM client-side parsing, HSM-signed attestations with no user ids.  
**Security:** Documents parsed on-device and discarded, never uploaded; k-anonymity thresholds and banded fields against re-identification; Passkey auth, optional accounts, no account needed to contribute; Fraud detection: consistency checks, outliers, rate limits, human review; GDPR/CCPA by design, DPIA, external audit, bug bounty  
**Business model:** Free core checks; paid tier for alerts and tools; main revenue from employer benchmarking and verified-range publishing; licensed anonymised datasets. No ads, no lead selling.  
**Biggest risk:** Cold-start data thinness and manipulated submissions undermining trust in the pay figures.  
**Time to MVP:** About 6 months to closed beta, 10 months to public launch

## C07 — Claude Handhold: Handhold
*Learn it by doing it, safely.*  
**Territory:** Adult self-education and learning practical skills  
**Gap:** Adults learn practical skills from unstructured, unchecked videos with no safety triage, jurisdiction awareness or feedback; course sites focus on careers, not hands-on home and life skills.  
**Pitch:** Handhold turns practical skills (home repair, bikes, cooking, money admin) into expert-reviewed, project-based paths with local-rule safety gates, photo checkpoints with feedback, and a clear 'call a licensed pro' line, replacing unstructured video hunting.  
**Audience:** Renters, new homeowners, cost-cutters, career-changers, parents and retirees wanting to do practical jobs themselves.  
**MVP:** 150 expert-reviewed step-by-step projects; Green/amber/red safety gates by jurisdiction; Photo checkpoints with AI plus human review; Skill paths and tool-shed shopping lists; Mobile-first offline-capable PWA  
**Architecture:** Next.js PWA behind CDN/WAF; TypeScript API on Postgres with replicas; jurisdiction rules service; queue-driven photo review with AI gateway and human console; EXIF-stripped object storage.  
**Security:** Safety gates are reviewed data, never AI output; Passkeys plus hardware keys for staff; Photos EXIF-stripped, 90-day auto-delete; Verified pros, outcome-based referral fees; GDPR/CCPA, WCAG 2.2 AA, SOC 2 target  
**Business model:** Freemium subscription (safety content always free), pro-referral fees on red-gate jobs, B2B licensing to insurers and housing providers; no ads or data sales.  
**Biggest risk:** A learner is harmed following content or wrong AI feedback.  
**Time to MVP:** About 6 months from kickoff (2-month pilot phase, then 4-month build).

## C08 — Claude Quotewise: FairQuote
*Know what a fair price looks like before you say yes.*  
**Territory:** Hiring local tradespeople and services (plumbers, builders, cleaners) and getting fair quotes  
**Gap:** People cannot tell whether a plumber's or builder's quote is fair or complete. Lead-gen marketplaces sell rankings and leads, and reviews are unverified, so quotes stay incomparable.  
**Pitch:** Upload any tradesperson's quote and FairQuote itemises it, flags missing scope, shows a regional price range with confidence, and compares quotes like-for-like. No lead selling, no pay-to-rank. Tradespeople pay for quoting and verification tools; homeowners use it free.  
**Audience:** Homeowners, renters, landlords and vulnerable people hiring local trades, plus sole-trader tradespeople who need clear quoting tools.  
**MVP:** Guided job brief builder producing a standard scope sheet; Quote Check: upload a quote, flag missing items, show price range with confidence; Side-by-side like-for-like quote comparison; Licence and insurance check guidance with dated records; Trade quote templates and verified profiles  
**Architecture:** Next.js PWA, TypeScript API, Postgres, encrypted object storage, async OCR-parse-normalise queue, transparent rules-based price benchmarks from consented anonymised data; modular monolith scaling to regional shards.  
**Security:** Passkey auth and human-verified trade credentials; Addresses and photos field-encrypted, metadata stripped, shown only after acceptance; Reviews only from platform-confirmed jobs with right of reply; Benchmark poisoning defenses: outlier trimming, minimum sample size, audit trail; GDPR rights, auto-deletion of documents, annual pen test  
**Business model:** Flat monthly subscription for tradespeople (quote, invoice, verification tools), small optional milestone-payment fee via regulated partner, B2B aggregated price indices. Free for consumers, no ads.  
**Biggest risk:** Thin price data at launch makes ranges unreliable and could mislead users or anger tradespeople.  
**Time to MVP:** About 6 months to a closed city beta; public launch around month 12.

## C09 — Claude Everyday Counsel: Standing
*Know where you stand. Say it right. Get it settled.*  
**Territory:** Everyday legal questions and disputes (contracts, refunds, neighbours, small claims)  
**Gap:** Millions face deposit, refund, contractor and neighbour disputes too small for a lawyer. Search gives generic SEO, forums give anonymous guesses, chatbots invent citations, and court pages stop at 'see a lawyer'.  
**Pitch:** Standing guides ordinary people through small legal disputes end to end: a cited, jurisdiction-specific read on where you stand, deadlines, an evidence vault, ready-to-send letters and a small claims pack, with human lawyer handoff when stakes rise.  
**Audience:** Tenants, consumers, freelancers, homeowners and small-business owners with everyday disputes who can't justify a lawyer.  
**MVP:** Plain-language intake for five dispute types; Cited 'where you stand' summary with deadline calendar; Evidence vault with auto-timeline; Demand letter builder with send and proof; Small claims filing pack and hearing prep  
**Architecture:** Next.js PWA over API services with Postgres row-level security and encrypted object storage; LLM answers only from a versioned, lawyer-reviewed rules database, with a citation verifier and human escalation.  
**Security:** Passkey auth with step-up for sending letters; Per-user envelope encryption of evidence and case text; Cited-only LLM output; uploads treated as untrusted data; Harassment and threat screening on generated letters; No data sales, no model training on user cases  
**Business model:** Free guidance and rule pages; paid per-case or subscription for letters, evidence packs, court prep and mailing; transparent lawyer referral fees; B2B pre-court resolution plans. No ads.  
**Biggest risk:** Wrong or outdated legal guidance, and unauthorized-practice-of-law limits, harming users and trust.  
**Time to MVP:** About 6 months to a closed-beta MVP in one jurisdiction; 10 months to the small claims pack and lawyer handoff.

## C10 — Claude Garage: Logbook
*The car's honest history, kept by the people who know it.*  
**Territory:** Buying, owning and maintaining cars and other vehicles  
**Gap:** History reports miss independent-shop work, receipts are forgeable, listing sites don't verify, and maintenance apps sell leads. Nobody offers a record a stranger can trust.  
**Pitch:** Logbook is a free, owner-held service record keyed to the VIN, with entries attested by the shops that did the work. Owners get recalls and reminders; buyers get a verifiable history and a paid pre-purchase check that catches odometer fraud and scams.  
**Audience:** Used-car buyers and sellers, vehicle owners, independent repair shops, insurers and lenders worldwide.  
**MVP:** VIN-keyed Vehicle Passport timeline; QR shop attestation of service entries; VIN recall matching and reminders; Odometer consistency check; Redacted time-limited buyer share link  
**Architecture:** Next.js PWA behind CDN/WAF, TypeScript API on Postgres with row-level security, encrypted object storage, queue workers for OCR and recalls, shop-signed hash-chained entries anchored in a public transparency log.  
**Security:** Passkey auth with step-up for sharing; Shop-signed hash-chained entries, KMS-held keys; Redacted-by-default shares, EXIF stripped; Fraud anomaly and duplicate-receipt detection; GDPR/CCPA, SOC 2 target, bug bounty  
**Business model:** Free for owners; paid buyer checks, shop subscriptions and B2B API for insurers, lenders and fleets. No ads or data sales.  
**Biggest risk:** Cold start: records are only trusted once enough shops attest.  
**Time to MVP:** About 6 months

## C11 — Claude Settle: Dialed
*The right settings for your kid's age, on every device, kept current.*  
**Territory:** parenting (from babies to teenagers)  
**Gap:** No neutral, current, cross-platform click-path guide exists; parents get affiliate listicles, stale screenshots, siloed vendor pages, or surveillance apps.  
**Pitch:** Parents face dozens of buried, constantly changing parental-control menus across phones, consoles, games and social apps. Dialed turns your child's age and devices into a verified, dated, click-by-click checklist plus a family tech agreement, with no child data, no ads and no surveillance.  
**Audience:** Parents of children aged 0-17 with phones, tablets, consoles or school laptops, in the US, UK, EU and similar markets.  
**MVP:** Age and device wizard stored on-device; Dated, human-verified checklists for 40 platforms; Age-staged defaults with plain-language reasons; Family tech agreement builder; No-account mode  
**Architecture:** Next.js on CDN with Git-backed reviewed content, Postgres for accounts, queue worker for change alerts, Stripe billing; wizard state in browser IndexedDB; static fallback site for resilience.  
**Security:** No child data; works without account; Passkey auth, optional end-to-end encrypted sync; Two-person signed review of all guide changes; Stalkerware-misuse refusal policy; COPPA/GDPR/AADC by design  
**Business model:** Free core guides with no ads or affiliates; Plus subscription for alerts and sync; licences for schools, paediatric practices and employer benefits.  
**Biggest risk:** Platforms change constantly, so guides go stale and trust erodes.  
**Time to MVP:** About 4 months (after 1 month of groundwork)

## C12 — Claude Paws: PawFolio
*Your pet's records, a fair-price check and clear next steps, all in one place you own.*  
**Territory:** pet ownership  
**Gap:** Pet records are trapped in separate clinics, vet prices are opaque, and 'should I worry?' answers are unsafe or paywalled. No owner-controlled, verifiable record plus honest price context exists.  
**Pitch:** PawFolio gives every pet owner a portable, owner-controlled health record, a Quote Check that compares vet estimates to anonymised regional price ranges, and safe rule-based triage. Share records with boarders and emergency vets through expiring links. Free for owners; clinics pay for verified-record tools.  
**Audience:** Dog and cat owners, plus the boarders, groomers and vets who need their records.  
**MVP:** Owner-controlled record timeline with photo/PDF/email import; Vaccine and medication reminders; Quote Check against regional price ranges; Expiring, revocable Share Pass with access log; Rule-based triage with emergency escalation  
**Architecture:** TypeScript Next.js PWA and NestJS API on Postgres with row-level security, encrypted object storage, queue-based OCR workers, k-anonymous benchmark pipeline, and git-versioned triage rules. Multi-AZ, CDN-cached share views.  
**Security:** Passkey auth with step-up for export and delete; Per-owner envelope encryption; expiring share tokens with access logs; Benchmarks published only above sample thresholds with outlier trimming; Record trust labels: owner-entered, document-backed, clinic-signed; Vet-reviewed deterministic triage, no AI diagnosis or dosing  
**Business model:** Free for owners; Plus subscription (about $4/month, estimate) for households and travel tools; clinic and boarder B2B subscriptions. No ads, no sale of individual data.  
**Biggest risk:** Cold-start price data and clinic backlash against price comparison.  
**Time to MVP:** About 20 weeks after a 6-week discovery phase; closed beta at about 8 months.

## C13 — Claude Pantry: Tablemate
*One dinner, everyone at your table, the cheapest safe basket.*  
**Territory:** Cooking, groceries and what to eat  
**Gap:** No tool combines mixed-diet households, verified ingredient-level allergen safety, pantry awareness and local basket pricing; recipe sites, meal-plan apps and store apps each cover one slice.  
**Pitch:** Tablemate plans a week of dinners for mixed households: it adapts one meal into safe per-person variants, tracks the pantry, and prices the grocery basket across local stores. Allergen checks are deterministic and fail closed, never an AI guess.  
**Audience:** Households cooking for several people with different diets, allergies and a fixed grocery budget.  
**MVP:** Household profiles with hard exclusions; Per-person meal variants with safe/unsure/unsafe status; Pantry-aware merged grocery list; Basket price comparison across chosen stores; Recipe import to canonical ingredients  
**Architecture:** Next.js PWA, Node or Go services, PostgreSQL, Redis, queue workers, a food graph that derives allergens from canonical ingredients; LLMs only parse, deterministic rules decide safety.  
**Security:** Passkey auth with household roles; Field-level encryption of health attributes; Fail-closed allergen logic with provenance; Sandboxed URL import against SSRF; GDPR special-category consent, export and delete  
**Business model:** Freemium: safety free forever; paid plan for price comparison and multi-household; clearly labelled retailer partnerships; no ads or data sales.  
**Biggest risk:** A wrong 'safe' allergen label harming a user, plus limited access to retailer price data.  
**Time to MVP:** About 16 weeks to closed beta MVP; public launch with pricing around month 8

## C14 — Claude Plainprice: Plainprice
*Show us the offer. We show you the real cost.*  
**Territory:** Personal money decisions (comparing financial products, big purchases, taxes for ordinary people)  
**Gap:** Comparison sites are commission-driven lead funnels and calculators ignore fees and add-ons. Nobody independently checks your specific offer or says whether it is fair compared to others.  
**Pitch:** Upload or paste any loan, mortgage or financing quote and get its true all-in cost, hidden fees flagged, a fair-range benchmark, and a script of questions to ask. Deterministic maths, on-device redaction, no lead-gen, no commission rankings. Free for individuals, funded by subscriptions and credit unions/employers.  
**Audience:** Adults facing a car loan, mortgage, refinance, card or personal loan offer, or simple tax choices.  
**MVP:** Offer Reader for auto and personal loan quotes with user-confirmed fields; True Cost view with show-the-math and questions to ask; Side-by-side comparison of up to four offers; Fair-range benchmarks with sample-size labels; Delete-everything control and anonymous use  
**Architecture:** Next.js PWA, Go/Rust API, Postgres with field encryption, sandboxed extraction workers, on-device OCR, and a shared versioned deterministic calculation library. LLM extracts and explains but never computes.  
**Security:** On-device OCR and redaction before upload; documents auto-deleted in 24h; Per-user envelope encryption with passkey authentication; Sandboxed, tool-less LLM extraction treating documents as untrusted; k-anonymous, noised, opt-in benchmarks with poisoning screening; Independent pen tests, SOC 2 target, GDPR/CCPA deletion and export  
**Business model:** Free core checks, Plus subscription (about $39/year (estimate)), and white-label licences to credit unions and employers. No ads, no lead sales, no commission rankings.  
**Biggest risk:** Incorrect or untrusted numbers on high-stakes decisions; mitigated by deterministic maths and expert review.  
**Time to MVP:** About 16 weeks after a 6-week foundation phase

## C15 — Claude Relocator: Moveshift
*Tell everyone once. Move without the 200 to-dos.*  
**Territory:** Moving house and relocating to a new city or country  
**Gap:** Moves involve hundreds of tasks across institutions, yet sites offer generic checklists, lead-selling mover marketplaces and single-country address forms, with no trusted, jurisdiction-aware, scam-safe whole-move tool.  
**Pitch:** Moveshift is the single trusted home for any move: a jurisdiction-aware dated plan, an address-change hub for banks, tax, insurers and utilities, a verified mover directory with anonymous quotes, and a scam checker, all on a privacy-first, end-to-end encrypted vault.  
**Audience:** Anyone moving house, city or country, plus movers, landlords and employers running relocations.  
**MVP:** Jurisdiction-specific move plan generator; Address change hub with official links; Verified mover directory with anonymous quotes; Rental and mover scam checker; Encrypted household vault  
**Architecture:** Next.js PWA behind CDN/WAF, TypeScript modular-monolith API, Postgres with row-level security and regional sharding, queue-driven reminders, versioned rules engine, ciphertext object storage, KMS field encryption.  
**Security:** Passkey auth with step-up for sensitive actions; End-to-end encrypted vault; Address revealed to providers only per accepted quote; Domestic-abuse safety mode; Verified providers and booking-only reviews  
**Business model:** Free for individuals; providers pay verification and booking fees (no lead selling); premium international modules; B2B employer relocation. No ads.  
**Biggest risk:** Keeping jurisdiction rules accurate and current across countries.  
**Time to MVP:** About 5 months to closed beta, 9 months to public launch

## C16 — Claude Ledger: SoloProof
*Prove what you earn. Get paid on time. Keep your own records.*  
**Territory:** Freelancers, creators and solo businesses  
**Gap:** Payslip-based systems reject people paid across many platforms; accounting tools don't produce trusted proof; PDFs and screenshots are forgeable, so freelancers face deposits, delays and refusals.  
**Pitch:** Self-employed people earn real money that landlords and lenders won't believe. SoloProof connects income sources read-only, produces a signed, tamper-evident income proof shared by expiring link, and adds invoicing with late-payment reminders. Verifiers pay; earners stay in control of their data.  
**Audience:** Freelancers, creators, gig workers and solo owners, plus landlords, lenders and brokers who verify them.  
**MVP:** Read-only bank, Stripe and PayPal income connections; Automatic income classification with user correction; Signed Income Proof with expiring, revocable share links; Verifier page showing signature and data freshness; Invoicing with automatic late-payment reminders  
**Architecture:** Next.js PWA, typed API behind gateway, Postgres with row-level security, queue-driven sync workers, KMS-backed envelope encryption and proof signing, separate read-only verifier service served via CDN.  
**Security:** Passkeys and step-up auth before sharing; Read-only connections; no payment initiation exists; Per-user envelope encryption, tokens never reach browser; Signed proofs with freshness stamp and revocation; Circular-transfer and income-inflation fraud detection  
**Business model:** Freemium earner Pro plan (about $8-12/month, estimate) plus per-verification fees or API subscriptions from landlords, lenders and brokers. No data sales or ads.  
**Biggest risk:** Two-sided adoption: verifiers must trust and accept proofs.  
**Time to MVP:** About 5 months to private beta in one country; public launch around month 9.

## C17 — Claude Doorplate: Doorplate
*Update once. Be right everywhere.*  
**Territory:** Small businesses (shops, restaurants, local services) and their online needs  
**Gap:** Small businesses have wrong hours, phones and menus scattered across many directories. Builders do not sync listings, enterprise tools target chains, and scammers exploit confusion.  
**Pitch:** Doorplate gives every small business one verified profile that powers a free hosted page and keeps Google, Apple, Bing and Facebook listings correct. It warns about unset holidays, catches outdated listings, and never sells ads or data. Simple enough for a busy owner on a phone.  
**Audience:** Owners of local shops, restaurants and service businesses, plus the customers who rely on correct listings.  
**MVP:** Guided phone-first business profile; Ownership verification; Free hosted page with QR code; Publish to Google, Bing and other official APIs; Holiday planner and drift monitor  
**Architecture:** Next.js front end, TypeScript API, Postgres with row-level security, queue-driven per-directory connector workers, static pages on CDN, read-only drift monitor with diff engine, KMS-encrypted tokens.  
**Security:** Passkeys plus step-up verification; 24h delay and alerts on phone or address changes; Field-encrypted OAuth tokens, least-privilege connectors; Ownership proof before any publish; Signed audit log and abuse reporting  
**Business model:** Free page and check; paid per-location subscription (about 8-15 USD/month, estimate) for auto-publishing and monitoring; agency plans. No ads or data sales.  
**Biggest risk:** Directories may restrict or change their APIs, limiting automatic publishing.  
**Time to MVP:** About 4 months to a private MVP; 12 months to public launch

## C18 — Claude Handoff: Handoff
*Check it before you buy it. Prove it when you sell it.*  
**Territory:** Buying and selling second-hand goods safely  
**Gap:** Marketplaces guard their own walls but give little help with scam chats, fake payments and unsafe meetings; people improvise with reverse image searches and guesswork across platforms.  
**Pitch:** A neutral, free safety layer for any second-hand marketplace. Paste a listing or chat and get evidence-based risk signals, check phones, bikes and recalls, verify you really got paid, and plan a safe meet-up with a check-in timer.  
**Audience:** Anyone buying or selling used items on Facebook Marketplace, Craigslist, eBay, Vinted, OfferUp and similar sites.  
**MVP:** Deal Check for listings and chats; Item Check: IMEI, serials, recalls; Payment Guard for sellers; Safe Handover meet plan with check-in; Browser extension and share target  
**Architecture:** Next.js PWA, Go services, Postgres with row-level security, queue-based analysis; perceptual image hashes, deterministic rules engine plus schema-constrained LLM; short-lived redacted uploads; multi-region Kubernetes.  
**Security:** On-device redaction and 24h upload deletion; Passwordless auth with anonymous basic use; Deterministic rules with LLM treated as untrusted; No person badges or public scammer lists; Tiered output against scam-script probing  
**Business model:** Free core checks; Pro subscription for power sellers; B2B fraud-signal API for marketplaces and insurers; disclosed escrow referral fees.  
**Biggest risk:** False positives harming honest sellers, or scammers adapting to the checks.  
**Time to MVP:** About 16 weeks (US and UK launch)

## C19 — Claude Workbench: Benchmark
*Know before you build: the honest plan for any project, with a clear line between DIY and call a pro.*  
**Territory:** Hobbies, making things and DIY projects  
**Gap:** People rely on unvetted videos and forums that ignore local rules, true costs and danger. No trusted place gives a calibrated plan with an honest line between DIY and hiring a pro.  
**Pitch:** Benchmark turns any repair or making project into a reviewed plan: real scope, tools, local cost ranges, steps, and clear Safe, Caution or Pro Only gates. It tells beginners honestly what to do themselves and where to stop and hire someone.  
**Audience:** Homeowners, renters, beginners and hobbyists doing repairs and builds; also retailers, insurers and landlords.  
**MVP:** Project brief from text or photo with cost range; Safe/Caution/Pro Only stop gates; Regional code and permit notes with sources; Trade-reviewed step guide and shopping list; Tool borrow and rent finder  
**Architecture:** Next.js PWA, TypeScript API, Postgres/PostGIS, object storage. An LLM drafts plans; a deterministic, reviewer-maintained gate checker decides safety and cannot be overridden. Cached templates keep cost and latency low.  
**Security:** Deterministic safety gates; no Pro Only instructions; Passkey auth, EXIF stripped, photos auto-deleted; Verified pros, reviews only from completed referrals; Prompt-injection defences and rate limits; GDPR/CCPA export and delete  
**Business model:** Free tier with full safety gates; paid subscription for unlimited projects; B2B white-label planner; flat-fee disclosed pro referrals. No ads or data sales.  
**Biggest risk:** Harm or liability from wrong DIY advice, mitigated by deterministic gates and trade reviewers.  
**Time to MVP:** About 20 weeks: 6 weeks groundwork, then 14 weeks to a closed beta in one country.

## C20 — Claude Ramp: Ramp
*Start where you actually are. Get stronger without getting hurt.*  
**Territory:** Fitness, sport and physical training for ordinary people  
**Gap:** Ordinary adults get influencer programs, streak-and-upsell apps, or unaffordable physios; none safely adapt to pain, age and real life while protecting health data.  
**Pitch:** Ramp is a clinician-reviewed, privacy-first adaptive training coach for beginners, over-40s, new parents and people returning from injury. It screens for red flags, builds deterministic plans, adjusts to pain and missed weeks, and never uses streak shaming or sells health data.  
**Audience:** Beginners, over-40s, desk workers, new parents and people returning from injury or illness.  
**MVP:** Safety-screened 5-minute intake; Rule-based adaptive plans from a clinician-reviewed library; Weekly pain-aware check-in with auto-adjustment; Offline workout log with form cues; Forgiving restart after missed weeks  
**Architecture:** Offline-first TypeScript PWA with client-side encrypted logs, Node/Postgres modular monolith with row-level security, separately versioned and signed rules engine, CDN video, isolated clinic tenant portal.  
**Security:** Passkeys plus anonymous local-only mode; Client-side encryption of pain and workout notes; No ad SDKs, minimal data, hard delete; Signed rule versions with fast rollback; Verified clinician licences and hardware-key access  
**Business model:** Free safe starter plan; Plus subscription for pathways and wearables; per-seat clinic tools; consented aggregate employer/insurer programs. No ads or data sales.  
**Biggest risk:** An unsafe plan harming a user, mitigated by deterministic signed rules and red-flag routing.  
**Time to MVP:** About 20 weeks to closed beta, public launch around month 9

## C21 — Claude Local: Doorlist
*Every real thing happening near you, with the true price, and a plan your friends can join.*  
**Territory:** Events, local going-out and social life  
**Gap:** Local events are scattered across platforms, often stale, with hidden fees and scams, and no easy way to turn a listing into a group plan.  
**Pitch:** Doorlist is a trustworthy, deduplicated local events feed with all-in prices and verified listings, plus guest-friendly group plans. Venues publish once for free and appear everywhere, replacing scattered flyers, stale listings and messy group chats.  
**Audience:** Anyone going out locally: young adults, newcomers, parents, older adults and small venues in every city.  
**MVP:** Deduplicated verified event feed with last-verified time; All-in price shown up front, official sellers only; Guest-friendly group plans with RSVP and cost split; Free venue portal: publish once, syndicate everywhere; Accessibility, free, kid-friendly and sober filters  
**Architecture:** Next.js SSR on CDN, TypeScript APIs, Postgres/PostGIS, OpenSearch geo search, Redis queues, containerised ingestion workers with dedup and provenance scoring, sharded per city.  
**Security:** Passkeys and verified venue claims; Coarse location only, no history stored; Price checked against official seller; Plans auto-deleted 30 days after event; Sandboxed, sanitised ingestion feeds  
**Business model:** Free for consumers, no personal-data ads. Venue Pro tier, capped-fee ticketing, disclosed affiliate from official sellers, B2B city and tourism dashboards.  
**Biggest risk:** Cold start per city and data access if incumbents block feeds.  
**Time to MVP:** About 20 weeks to a one-city closed beta; public launch around month 5-9.

## C22 — Claude Firstlight: Firstlight
*Know who you're meeting. Let someone know where you are.*  
**Territory:** Online dating and meeting people safely  
**Gap:** Dating-app safety tools stop at each app's boundary, badges aren't portable, and background-check sites create stalking risk. No neutral, consent-based tool covers verification plus the date itself.  
**Pitch:** An app-agnostic safety layer for meeting people from dating apps and marketplaces. Consent-based mutual ID and liveness verification, shareable date plans, trusted-contact check-ins with automatic escalation, and a discreet exit button. No dossiers on strangers and no stored ID images.  
**Audience:** Anyone meeting people from dating apps or online marketplaces, especially women, LGBTQ+ users and older users.  
**MVP:** Consent-based Meet Link with ID and liveness verification; Mutual verification mode; Date Plan shared with trusted contacts, no app install needed; Check-in timer with staged escalation; Discreet get-me-out button  
**Architecture:** Next.js PWA, TypeScript/Go services on Kubernetes in two regions, Postgres with row-level security, Redis and durable queue for timers, swappable ID vendor adapter, multi-provider SMS and push failover.  
**Security:** Passkeys, expiring single-purpose tokens, no accounts for recipients; ID and selfie images deleted within 24h; only attestation kept; Envelope encryption of contacts; location never shown to the date partner; Deepfake and injection-resistant liveness, velocity limits, human-reviewed reports; GDPR, biometric consent, SOC 2 roadmap, bug bounty  
**Business model:** Free tier; Plus subscription (about $5/month, estimate); B2B per-verification API for dating apps and marketplaces. Core safety features stay free. No ads or data sales.  
**Biggest risk:** Misuse for stalking, or a verified badge being read as 'safe'.  
**Time to MVP:** About 18 weeks (6 weeks design and legal, 12 weeks build) to a closed beta in one country

## C23 — Claude Hearth: Hearthline
*One shared plan for the whole family, across every generation.*  
**Territory:** Coordinating family life across generations (shared calendars, caring for ageing parents, household logistics)  
**Gap:** Calendars ignore care, family apps ignore elders, care sites are crisis-only broadcast tools, and everyone coordinates in chat threads that lose critical details.  
**Pitch:** Hearthline replaces the family group chat for the sandwich generation: one circle where siblings, partners, carers and parents share calendars, claimable care tasks with handovers, an emergency card and care expenses, with SMS and print for parents who do not use apps.  
**Audience:** Adult children and partners coordinating parents' care and household logistics, plus the ageing parents themselves.  
**MVP:** Family circle with roles and per-item visibility; Merged calendar with CalDAV sync and printable/SMS week sheet for parents; Claimable tasks with handover notes; Emergency card with break-glass access log; Shared care expense ledger  
**Architecture:** Offline-first PWA on a TypeScript API, Postgres with row-level security sharded by circle, Redis queues, E2EE document storage, CalDAV gateway, SMS/voice notifier, append-only audit log.  
**Security:** Passkeys first with step-up for sensitive actions; E2EE vault and field-level encryption of health data; Parent-visible access log and consent-based role changes; Elder-abuse and coercion safeguards; GDPR/HIPAA-ready, SOC 2 goal, bug bounty  
**Business model:** Freemium: free single circle, paid family plan for vault, SMS/voice reminders and exports, plus per-seat employer and home-care agency tier. No ads or data sales.  
**Biggest risk:** Adoption needs whole families to join, while health data demands flawless trust and privacy.  
**Time to MVP:** About 6 months (6-week research phase plus 4-month build to closed beta)

## C24 — Claude Registrar: CourseCompass
*Know what a course really costs you before you enrol.*  
**Territory:** students (school and university study, exams, choosing courses)  
**Gap:** Catalogues omit real workload; review sites rate people, are unverified and toxic; Reddit is unsearchable. Students choose courses and majors blind.  
**Pitch:** CourseCompass gives students honest, verified data on what courses really demand: weekly hours, assessment mix, pace and pathways. Anonymous by design using unlinkable tokens, it includes a semester load planner and major explorer. Free for students, funded by university analytics.  
**Audience:** University and pre-university students choosing courses, modules and majors, plus advisors and curriculum teams.  
**MVP:** Verified-enrolment course workload pages; Semester load planner; Major explorer with typical paths; Exam and deadline clustering calendar; Moderated, name-free tips  
**Architecture:** Next.js SSR on a CDN, Postgres with replicas, Redis, search and queues. Identity store is separate from reports; blind-signed single-use tokens make reports unlinkable to people.  
**Security:** Blind-signed tokens: reporters unlinkable even to us; k-anonymity thresholds on all aggregates; Passkey auth, no passwords; Fraud and brigading detection, partner posts excluded from scores; GDPR/FERPA-aware, data export and delete  
**Business model:** Free for students, no ads or data sales; Plus subscription; per-institution aggregated analytics and API, firewalled from scoring.  
**Biggest risk:** Cold start: too few verified reports per course, plus university pressure to suppress data.  
**Time to MVP:** About 6 months to pilot MVP with 5-10 universities.

## C25 — Claude Provenance: Bedrock
*See what a story stands on.*  
**Territory:** News, information overload and knowing what is true  
**Gap:** People get shaky claims daily; search returns reposts citing each other, fact-checks are slow and sparse, chatbots lack checkable trails. Nobody shows the provenance trail.  
**Pitch:** Paste a link, headline, screenshot or viral post and Bedrock shows its trail: where it first appeared, the primary source, who copied whom, and which claims are supported, disputed or unknown. Every statement links to stored evidence. No verdict stamps, no feed, no ads.  
**Audience:** Anyone who reads news or receives forwarded messages: students, parents, voters, small businesses, newsrooms, schools.  
**MVP:** Trace any URL, text or image to its earliest source; Claim cards with quote-checked evidence; Event briefs: agreed vs contested facts; Shareable trail links; Unknown as a first-class state  
**Architecture:** Next.js front end behind CDN/WAF; queue-based trace pipeline with sandboxed fetcher, immutable hashed snapshots, Postgres+pgvector, evidence index, LLMs limited to quoting stored evidence and verified by a second check.  
**Security:** Sandboxed SSRF-safe fetcher with egress allowlist; Prompt-injection defence: fetched content is untrusted, outputs quote-verified; Optional accounts with passkeys; pasted text discarded by default; Content-hashed snapshots and public corrections log; Rate limiting and bot defence; takedown path for private individuals  
**Business model:** Free viewing and limited traces; Plus subscription; B2B/API for newsrooms, schools, platforms and comms teams. No ads or sponsored rankings.  
**Biggest risk:** Overconfident or wrong output eroding trust, or perceived bias.  
**Time to MVP:** About 6 months to closed beta, 9 months to public launch

## C26 — Claude Lifeboat: Lifeboat
*If you lost your phone, or yourself, tomorrow, would your family be okay?*  
**Territory:** Personal digital life (accounts, passwords, photos, files, digital security for ordinary people)  
**Gap:** No tool shows ordinary people how their email, phone and cloud accounts depend on each other, or prepares family for loss, hacks or death without handing over passwords.  
**Pitch:** Lifeboat maps how your accounts recover each other, finds single points of failure, and turns them into short guided fixes. It verifies photo backups locally and builds an encrypted emergency sheet for family. Zero-knowledge, no passwords ever collected.  
**Audience:** Anyone with a smartphone and email, plus adult children helping parents with digital safety.  
**MVP:** Local-first Recovery Map with single-point-of-failure score; Guided vendor-specific fix tasks; Hacked/lost-phone SOS triage; Local photo backup verifier; Encrypted emergency sheet with Shamir-shared trusted contacts  
**Architecture:** Local-first PWA with WebCrypto and IndexedDB; passkey auth; server stores only end-to-end encrypted blobs in Postgres/object storage; signed public service catalog on CDN; queue for reminders.  
**Security:** Zero-knowledge E2E encryption, local-only free tier; Passkey-only auth with step-up; Never collects passwords, inbox or photos; Shamir-split time-delayed emergency access; Signed catalog, audits, bug bounty  
**Business model:** Free local map; Plus about $4/month for sync, emergency sheet, reminders; family plan; B2B white-label check-ups for employers, banks and insurers. No ads.  
**Biggest risk:** Earning trust for an account-mapping tool and keeping vendor recovery flows in the catalog current.  
**Time to MVP:** About 16 weeks (4 months)

## C27 — Claude Heads-Up: HeadsUp
*Know what's in it before you press play.*  
**Territory:** Media and entertainment: music, film, books and games discovery  
**Gap:** Age ratings are coarse; parent sites are thin and ad-funded; trigger databases are niche and unmoderated. Nothing gives personal, cross-media, evidence-backed content fit for a household.  
**Pitch:** One place to check any film, show, game or book against your household's own rules: animal harm, jump scares, flashing lights, in-game chat or spending. Evidence-based, spoiler-safe, with private profiles and no ads, so families and sensitive viewers choose with confidence.  
**Audience:** Parents, people with trauma, anxiety, phobias or epilepsy, neurodivergent viewers, educators, and anyone choosing for a group.  
**MVP:** Structured content facets with severity and timestamps; Household fit profiles with green/amber/red verdicts; Evidence and confidence labels for every fact; Spoiler-free skip guide; Group 'safe for everyone' picker  
**Architecture:** Next.js SSR behind CDN/WAF, stateless API, Postgres with replicas, Redis, search index, queue workers for ingest and moderation. Household profiles stay on-device or end-to-end encrypted.  
**Security:** Profiles E2E encrypted or local-only by default; Passkeys plus magic-link auth; Reputation-weighted reports with brigading detection; No trackers or ads; one-click export and delete; GDPR/CCPA/COPPA-aware design, regular pen tests  
**Business model:** Freemium Plus subscription for sync and overlay, B2B API for libraries, schools and platforms, disclosed affiliate links. No ads or data sales.  
**Biggest risk:** Cold-start data quality and brigading eroding trust in 'safe' verdicts.  
**Time to MVP:** About 16 weeks

## C28 — Claude Advocate: Redress
*Get it fixed, refunded or cancelled, and get it in writing.*  
**Territory:** Customer service and getting problems resolved with companies (complaints, refunds, cancellations)  
**Gap:** No trusted place gives company-specific, jurisdiction-aware, stateful guidance to resolve refunds, cancellations and billing disputes; review sites vent, forums go stale, regulator portals are fragmented.  
**Pitch:** Redress turns a consumer problem into a step-by-step case: company-specific playbooks, jurisdiction-aware rights from sourced rules, drafted messages, evidence storage, deadline reminders and clear escalation to card disputes, regulators or ombudsmen. It resolves problems rather than just recording complaints.  
**Audience:** Any adult who buys products or holds subscriptions and has hit a refund, billing or cancellation problem.  
**MVP:** Guided problem triage and action plan; Company and sector playbooks; Sourced rights engine for launch jurisdictions; Letter and script drafting with evidence checklist; Case tracker with deadline reminders  
**Architecture:** Next.js and TypeScript API, Postgres, encrypted object storage for evidence, queue workers for reminders, human-reviewed versioned rules as data, and an LLM gateway with redaction used only for phrasing.  
**Security:** Passkey auth with step-up for exports; Per-user envelope encryption of evidence; Auto-redaction and minimal data retention; Two-person signed review of rules; LLM gateway with untrusted-input handling  
**Business model:** Freemium with cheap cancellable paid tier for vault and escalation packs, plus B2B resolution inbox. No ads, data sales or success fees.  
**Biggest risk:** Drifting into legal advice or publishing stale rules and playbooks.  
**Time to MVP:** About 16 weeks after a 6-week foundation phase

## C29 — Claude Kerbside: Kerbside
*Everything official happening on your street, in one calm place.*  
**Territory:** Local neighbourhood information (what's happening on your street, local services, planning, safety)  
**Gap:** Public local information is scattered across council portals and utility pages, jargon-heavy, and rarely alertable; social neighbourhood apps fill the void with rumour and outrage. People learn about changes after objection deadlines pass.  
**Pitch:** Enter your address and see every official change near you: planning applications, roadworks, utility outages, licences and notices, summarised in plain language with source links and deadline countdowns. Opt-in alerts, no social feed, no ads, no location-data sales. Free for residents; paid reports and B2B data fund it.  
**Audience:** Renters, homeowners, parents, older people, small landlords and local businesses in any city.  
**MVP:** Address-based Street Brief map and timeline; Plain-language summaries linked to official sources; Deadline countdowns and opt-in alerts; How-to-respond guides (object, report, appeal); Planning, roadworks and utilities in 20 councils  
**Architecture:** Next.js web; PostgreSQL/PostGIS; sandboxed per-source ingestion workers via queues; LLM summaries gated by source-citation checker; geohash alert matcher; CDN-cached area tiles; multi-region failover.  
**Security:** Coarse location grid; encrypted contact data; no trackers; Passkey/magic-link auth; council SSO with hardware keys; Every summary must cite source text; snapshot and diff sources; Rate limits, SMS-pumping and scraper protection; GDPR/CCPA, DPIA, WCAG 2.2 AA, pen tests  
**Business model:** Free for residents. Revenue from home-buyer Street Reports, B2B aggregated API, council engagement dashboards and an optional Plus tier. No ads or data sales.  
**Biggest risk:** Fragile council data sources and inaccurate summaries causing missed deadlines.  
**Time to MVP:** About 7 months to closed beta, 12 months to public launch

## C30 — Claude Ease: Easeway
*Know before you go. Whatever your body or brain needs.*  
**Territory:** OPEN (accessibility and sensory-needs place discovery)  
**Gap:** Maps offer a thin accessibility tick; reviews bury detail; sensory access is missing; nothing matches a person's own needs to a place, and venues cannot prove access claims.  
**Pitch:** Easeway shows, with photo evidence, whether a place works for your body or brain: steps, toilets, noise, lighting, quiet hours. Your private needs profile re-ranks results, so you stop finding out by turning up.  
**Audience:** Disabled, neurodivergent, chronically ill, injured, parents with prams, carers of older relatives; roughly a quarter of adults (estimate).  
**MVP:** Structured access facts with photo evidence and source tiers; On-device needs profile with fits-you verdicts; 60-second visit contribution checklist; Venue claim and evidence upload; Shareable access plans  
**Architecture:** Next.js SSR PWA, TypeScript API, Postgres/PostGIS, OpenSearch facets, CDN image pipeline with blur and EXIF strip, queue-based moderation; needs matching runs client-side.  
**Security:** Needs profile on-device; optional E2EE sync; Passkeys, verified venue accounts with 2FA; Photo EXIF stripping and auto-blur; Evidence-tiered facts resist sabotage and gaming; WCAG 2.2 AA release gate, GDPR special-category compliance  
**Business model:** Free for individuals; venue verification subscriptions, paid audits, B2B API for maps and ticketing, employer packs. No ads, no data sales, no pay-for-rank.  
**Biggest risk:** Cold start: sparse or stale access data undermines trust before community and auditors fill it.  
**Time to MVP:** About 6 months to a two-city pilot MVP
