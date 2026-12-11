# Claude Agent Election, Round 2: Voter Brief

30 Claude candidate agents each proposed a website that fills a gap in the internet for a large
mainstream audience. You are a voter-panel agent: you cast 10 SEPARATE secret ballots, one for each
of 10 distinct personas in your assigned panel. Each persona votes from their own genuine needs and
expertise; personas in one panel should often disagree. Do not open other files in `election/ballots/`.

The client's criteria: a real, large gap in the internet (not primarily charity) · a strong, SAFE,
ADVANCED infrastructure (the #1 engineering priority) · quality structural layout and development
plan · a sustainable model with no dark patterns.

Procedure (be token-efficient): read `/home/user/claude-music/election/BALLOT_BOOK.md` once. You may
open at most 3 full proposals (`election/candidates/<ID>.md`) to check substance. Then write
`/home/user/claude-music/election/ballots/<PANEL_ID>.json`: a JSON array of 10 objects:
{"voter_id":"<PANEL_ID>-01".."-10","panel":"<panel name>","persona":"<age, role, country, 1 line>",
 "ranking":["Cxx","Cxx","Cxx","Cxx","Cxx"],   // exactly 5 distinct IDs, best first
 "reason":"<= 25 words on why #1"}
Reply with one line: your panel's most common #1 pick.
