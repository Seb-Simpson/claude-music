import json, glob, collections as C
rows=[json.loads(l) for f in sorted(glob.glob('bots/*.jsonl')) for l in open(f) if l.strip().startswith('{')]
n=len(rows); cnt=lambda k: C.Counter(r[k] for r in rows)
avg=sum(int(r['rating']) for r in rows)/n
print(f"bots {n}  avg rating {avg:.2f}/5")
for k in ['got_it','return','freq','rating']: print(k, dict(sorted(cnt(k).items(), key=lambda x: -x[1])))
by=C.defaultdict(list)
for r in rows: by[r['id'][0]].append(int(r['rating']))
print('by group', {g: round(sum(v)/len(v),2) for g,v in sorted(by.items())})
fw=[r for r in rows if int(r['case'][1:])>=36]; ln=[r for r in rows if int(r['case'][1:])<36]
for name,s in [('link cases',ln),('forwarded-message cases',fw)]:
    print(name, len(s), 'avg', round(sum(int(r['rating']) for r in s)/len(s),2), 'got_it', dict(C.Counter(r['got_it'] for r in s)))
json.dump({'n':n,'avg':avg,**{k:dict(cnt(k)) for k in ['got_it','return','freq','rating']}}, open('bots/summary.json','w'), indent=1)
