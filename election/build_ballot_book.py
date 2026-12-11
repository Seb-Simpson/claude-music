import json, glob, os
base = os.path.dirname(os.path.abspath(__file__))
out = ["# Ballot Book — Claude Agent Election", "",
       "One-page summaries of all candidates. Full proposals: `election/candidates/<ID>.md`.", ""]
for f in sorted(glob.glob(os.path.join(base, "candidates", "C*.json"))):
    c = json.load(open(f))
    out += [f"## {c['id']} — {c['campaign_name']}: {c['site_name']}",
            f"*{c['tagline']}*  ", f"**Focus:** {c['focus_area']}  ",
            f"**Pitch:** {c['pitch']}  ", f"**Helps:** {c['who_it_helps']}  ",
            "**MVP:** " + "; ".join(c["mvp_features"]) + "  ",
            f"**Architecture:** {c['architecture_summary']}  ",
            "**Security:** " + "; ".join(c["security_highlights"]) + "  ",
            f"**Biggest risk:** {c['biggest_risk']}  ",
            f"**Time to MVP:** {c['timeline_to_mvp']}", ""]
open(os.path.join(base, "BALLOT_BOOK.md"), "w").write("\n".join(out))
print("candidates:", len(glob.glob(os.path.join(base, 'candidates', 'C*.json'))))
