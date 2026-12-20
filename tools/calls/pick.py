# Group good call events into short phrases and print the best phrases per file.
import sys, json
ev = json.load(open(sys.argv[1]))
for fn, d in ev.items():
    good = [e for e in d['events'] if e['lowratio'] < -10 and e['snr'] >= 18 and 1400 <= e['cen'] <= 6500 and e['t0'] > 0.3 and e['peak'] > -9]
    phrases = []
    cur = []
    for e in good:
        if cur and (e['t0'] - (cur[-1]['t0'] + cur[-1]['dur']) > 0.7 or e['t0'] + e['dur'] - cur[0]['t0'] > 2.8):
            phrases.append(cur); cur = []
        cur.append(e)
    if cur: phrases.append(cur)
    rows = []
    for p in phrases:
        t0 = p[0]['t0']; t1 = p[-1]['t0'] + p[-1]['dur']
        act = sum(e['dur'] for e in p)
        if act < 0.3: continue
        score = sum(e['dur'] * e['snr'] for e in p) * (1.0 if act >= 0.6 else 0.7)
        rows.append((round(score, 1), t0, round(t1 - t0, 2), len(p), round(act, 2), int(sum(e['cen'] * e['dur'] for e in p) / act), round(sum(e['snr'] * e['dur'] for e in p) / act, 1)))
    rows.sort(reverse=True)
    print(f"\n{fn}  ({d['len']} s, {len(d['events'])} events, {len(good)} good)")
    for r in rows[:6]:
        print(f"   score {r[0]:6.1f}  t={r[1]:7.2f}  span={r[2]:4.2f}  events={r[3]}  active={r[4]:4.2f}  centroid={r[5]}  snr={r[6]}")
