import json, glob, os, sys
rnd = sys.argv[1] if len(sys.argv) > 1 else 'r3'
names = ['mara','kofi','ines','dex','priya','tomas']
areas = ['concept','logo','palette','type','home','trail','progress','motion','voice','sharing']
ballots = {os.path.basename(f)[len(rnd)+1:-5]: json.load(open(f)) for f in glob.glob(f'votes/{rnd}-*.json')}
out = {}
for a in areas:
    pts = {n: 0 for n in names}; blocks = {n: [] for n in names}
    for voter, b in ballots.items():
        v = b.get(a, {})
        for i, n in enumerate(v.get('rank', [])):
            if n in pts and n != voter: pts[n] += 5 - i
        for n in v.get('block', []):
            if n in blocks and n != voter: blocks[n].append(voter)
    order = sorted(names, key=lambda n: -pts[n])
    top = order[0]
    pick = next((n for n in order if not blocks[n]), None)
    out[a] = {'points': {n: pts[n] for n in order}, 'blocks': {n: v for n, v in blocks.items() if v},
              'status': 'locked' if not blocks[top] else 'contested', 'top': top, 'unblocked_pick': pick}
    print(f"{a:9} {out[a]['status']:9} top={top}({pts[top]}) pick={pick} " + ' '.join(f"{n}:{pts[n]}" for n in order) + ('  BLOCKS ' + str(out[a]['blocks']) if out[a]['blocks'] else ''))
json.dump(out, open(f'votes/{rnd}-tally.json', 'w'), indent=1)
print('ballots:', sorted(ballots))
