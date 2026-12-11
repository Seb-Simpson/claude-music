# Round 3 ballot

Areas (use these keys): concept, logo, palette, type, home, trail, progress, motion, voice, sharing

For each area, consider the six round-2 positions in design-room/round2/ (logos: round2/<name>-logo.svg if present, else round1/).
Write design-room/votes/r3-<you>.json:

{ "<area>": { "rank": [five rival names, best first], "block": [names you cannot live with], "note": "max 25 words" }, ... }

Rules
- You may NOT rank yourself; rank the other five. Your own position counts only by being ranked by others.
- "block" means you would refuse to sign a final spec built on that position. Blocks must be justified in the note. Blocking everything means the room never finishes, and you lose too.
- Tally: Borda points from rivals (5..1). An area locks when its top position has zero blocks. Otherwise the highest unblocked position is proposed, and contested areas go to debate.
