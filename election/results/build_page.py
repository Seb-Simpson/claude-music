import json, os
here = os.path.dirname(os.path.abspath(__file__))
r = json.load(open(os.path.join(here, "results.json")))
last = r["irv_rounds"][-1]["counts"]
W = r["irv_winner"]; R = max((c for c in last if c != W), key=lambda c: last[c])
bl = max(r["borda"], key=r["borda"].get)
P = r["pairwise_top6"]; names = {k: v["site_name"] for k, v in r["candidates"].items()}
ties = [o for o in r["top6_by_borda"] if o != bl and P[f"{bl}>{o}"] == P[f"{o}>{bl}"]]
note = ("It tied " + ", ".join(f"{names[o]} {P[f'{bl}>{o}']}–{P[f'{o}>{bl}']}" for o in ties) + ", so there is no strict Condorcet winner.") if ties else "It is the Condorcet winner among the top six."
keep = ["id","campaign_name","site_name","tagline","territory","pitch","the_gap","audience","mvp_features","architecture_summary","security_highlights","business_model","biggest_risk","timeline_to_mvp"]
data = {k: r[k] for k in ["n_ballots","first_preferences","borda","irv_rounds","irv_winner","top6_by_borda","pairwise_top6"]}
data.update(runner_up=R, borda_leader=bl, pair_note=note, repo="https://github.com/Seb-Simpson/claude-music",
            candidates={k: {f: v[f] for f in keep} for k, v in r["candidates"].items()},
            ballots=[{f: b[f] for f in ["voter_id","panel","persona","ranking","reason"]} for b in r["ballots"]])
js = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
html = open(os.path.join(here, "template.html")).read().replace("__DATA__", js)
os.makedirs(os.path.join(here, "site"), exist_ok=True)
open(os.path.join(here, "site", "index.html"), "w").write(html)
print("winner", W, "runner-up", R, "borda leader", bl, "|", note, "| bytes", len(html))
