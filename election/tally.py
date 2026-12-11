"""Count ranked ballots: instant-runoff (IRV), Borda, first preferences, Condorcet pairwise."""
import json, glob, os, itertools
from collections import Counter
base = os.path.dirname(os.path.abspath(__file__))
cands = {}
for f in sorted(glob.glob(os.path.join(base, "candidates", "C*.json"))):
    c = json.load(open(f)); cands[c["id"]] = c
ballots, rejected = [], []
for f in sorted(glob.glob(os.path.join(base, "ballots", "*.json"))):
    try:
        data = json.load(open(f))
        for b in (data if isinstance(data, list) else [data]):
            r = b.get("ranking", [])
            ok = len(r) == 5 and len(set(r)) == 5 and all(x in cands for x in r)
            (ballots if ok else rejected).append(b if ok else {"file": os.path.basename(f), "voter": b.get("voter_id"), "why": "invalid ranking"})
    except Exception as e:
        rejected.append({"file": os.path.basename(f), "why": str(e)})

first = Counter(b["ranking"][0] for b in ballots)
borda = Counter()
for b in ballots:
    for i, cid in enumerate(b["ranking"]):
        borda[cid] += 5 - i

# IRV: eliminate lowest each round; ties broken by lower Borda, then by ID.
remaining, rounds = set(cands), []
while True:
    tally = Counter({c: 0 for c in remaining}); exhausted = 0
    for b in ballots:
        top = next((c for c in b["ranking"] if c in remaining), None)
        if top: tally[top] += 1
        else: exhausted += 1
    active = sum(tally.values())
    rounds.append({"counts": dict(tally), "exhausted": exhausted, "active": active})
    leader, lv = max(tally.items(), key=lambda kv: (kv[1], borda[kv[0]]))
    if lv * 2 > active or len(remaining) <= 1:
        rounds[-1]["winner"] = leader; irv_winner = leader; break
    low = min(tally.values())
    pool = [c for c in remaining if tally[c] == low]
    # eliminate all zero-vote candidates at once (standard bulk elimination), else the single lowest
    elim = pool if low == 0 else [min(pool, key=lambda c: (borda[c], c))]
    if len(elim) == len(remaining): elim = elim[:-1]
    rounds[-1]["eliminated"] = sorted(elim)
    remaining -= set(elim)

# Condorcet among the top 6 by Borda: ranked beats unranked; both unranked = no preference.
top6 = [c for c, _ in borda.most_common(6)]
def pos(b, c): return b["ranking"].index(c) if c in b["ranking"] else 99
pair = {}
for a, c in itertools.permutations(top6, 2):
    pair[f"{a}>{c}"] = sum(1 for b in ballots if pos(b, a) < pos(b, c))
condorcet = next((a for a in top6 if all(pair[f"{a}>{c}"] > pair[f"{c}>{a}"] for c in top6 if c != a)), None)

res = {"n_ballots": len(ballots), "rejected": rejected,
       "by_panel": dict(Counter(b.get("panel","?") for b in ballots)),
       "first_preferences": dict(first.most_common()), "borda": dict(borda.most_common()),
       "irv_rounds": rounds, "irv_winner": irv_winner,
       "top6_by_borda": top6, "pairwise_top6": pair, "condorcet_winner_top6": condorcet,
       "candidates": cands, "ballots": ballots}
os.makedirs(os.path.join(base, "results"), exist_ok=True)
json.dump(res, open(os.path.join(base, "results", "results.json"), "w"), indent=2)
print("ballots:", len(ballots), "rejected:", len(rejected))
print("first prefs:", first.most_common(8))
print("borda:", borda.most_common(8))
print("IRV rounds:", len(rounds), "winner:", irv_winner, "final:", rounds[-1]["counts"])
print("Condorcet (top6):", condorcet)
