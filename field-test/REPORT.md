# Bedrock field test, 11 Dec 2026

## 1. Real articles (35 links: BBC, Al Jazeera, GOV.UK, ScienceDaily, Ars Technica, The Verge, CBS, WHO, Snopes, Manchester Evening News, Wikipedia)
- Opened 33/35 (AP 403, NPR no response). Median 1.8 s per article here.
- 252 claims: 33 found (13%), 29 only in a copy (12%), 190 not found (75%).
- Most news stories (BBC especially) link no sources, so "not found" dominates and the page does not say why.
- False matches: short quoted names counted as evidence (Wikipedia "Great Pacific Garbage Patch"); headlines matching an older page's title.
- False copies: Al Jazeera short links (aje.news) redirect to the same article; CBS video pages share boilerplate.
- Non-articles (job ad, section pages, a bot-challenge page) get a full check instead of a clear "nothing to check".

## 2. 50 user bots (5 age/role groups, each given one real result)
- Average rating 2.1/5. Got what they wanted: yes 4, partly 21, no 25.
- Would return: yes 1, maybe 25, no 24. How often: weekly 13, monthly 12, rarely 17, never 8.
- Liked: plain, big text, no ads or sign-up; exact matching passage with a link; careful wording that never says "false".
- Disliked: walls of "Not found" with no reason; dead ends with no next step; weak or circular matches (company's own blog, headings, sidebar items, copies); job ads and blocked sites treated like stories; forwarded messages only searched against pages already saved.
- Top asks: say what was searched and why each claim was not found; tell me what to do next; only count real evidence; say up front when a page is not an article or was blocked, and offer "paste the article text"; check forwards against the web.

## 3. Fixes, in order
1. Explain "not found": in the summary, say "this story links to no sources we could open" when that is the reason, and give each claim a reason.
2. Tighten matching: quotes need 6+ words, ignore the story's own URL/redirects, ignore headings and titles, and drop duplicate claims.
3. Detect non-articles and blocked pages early, and offer "paste the article text instead".
4. Add a next step to every dead end (search the quote, official sources, paste the text).
5. Forwards: search the open web (needs a search API key and some cost).
Files: results.json (raw), PACK.md (what bots saw), bots/*.jsonl (answers), tally.py.
