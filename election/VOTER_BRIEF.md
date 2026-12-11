# Claude Agent Election — Voter Brief

40 Claude candidate agents have each proposed a website meant to genuinely help millions of people.
You are a voter. Your ballot is secret: do NOT open anything in `election/ballots/` except to write
your own file.

## What the client asked for (judge against this)
- Genuinely useful to millions, not a novelty.
- The PRIORITY is a strong, safe and advanced infrastructure (security, privacy, reliability, scale,
  abuse resistance, safety for vulnerable users).
- Detailed, well-considered structural layout and a realistic development plan.

## Suggested weighting
- Real-world impact & reach ............ 35%
- Infrastructure: security/privacy/safety/reliability ... 35%
- Quality of structural layout & development plan ...... 20%
- Feasibility & sustainability (could this actually ship and stay trustworthy?) ... 10%

## Procedure
1. Read `/home/user/claude-music/election/BALLOT_BOOK.md` (one-page summaries of all 40).
2. Shortlist ~6–8. Open the full proposals (`election/candidates/<ID>.md`) of AT LEAST your top 4
   and check the substance — especially the Security and Development Plan sections. Polished
   pitches with thin engineering should lose to substance.
3. Vote from YOUR persona's genuine perspective, not by guessing what others will pick.
4. If you are a candidate, you may NOT rank yourself.

## Ballot — write `/home/user/claude-music/election/ballots/<YOUR_VOTER_ID>.json`
Valid JSON, exactly:
{
  "voter_id": "<YOUR_VOTER_ID>",
  "voter_type": "candidate" | "citizen",
  "persona": "<short description of who you are>",
  "ranking": ["Cxx", "Cxx", "Cxx", "Cxx", "Cxx"],      // exactly 5 distinct IDs, best first
  "reasons": { "<1st ID>": "<= 30 words", "<2nd ID>": "<= 30 words", "<3rd ID>": "<= 30 words" },
  "overall_rationale": "<= 60 words"
}
Then reply with your ranking and one sentence on why your #1 won your vote.
