# Find the loud call events in each recording (energy in the 1-8 kHz band), print them with simple descriptors.
import sys, os, wave, json
import numpy as np
wd = sys.argv[1]
out = {}
for fn in sorted(os.listdir(wd)):
    if not fn.endswith('.wav'): continue
    w = wave.open(os.path.join(wd, fn)); sr = w.getframerate(); n = w.getnframes()
    x = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32) / 32768.0
    w.close()
    hop = sr // 100; win = hop * 2
    nfr = (len(x) - win) // hop
    if nfr < 20: continue
    idx = np.arange(win)[None, :] + (np.arange(nfr) * hop)[:, None]
    fr = x[idx] * np.hanning(win)[None, :]
    sp = np.abs(np.fft.rfft(fr, axis=1)) ** 2
    f = np.fft.rfftfreq(win, 1 / sr)
    band = (f >= 1000) & (f <= 8000)
    low = (f >= 100) & (f < 1000)
    eb = sp[:, band].sum(1) + 1e-12
    el = sp[:, low].sum(1) + 1e-12
    cen = (sp[:, band] * f[band][None, :]).sum(1) / eb
    db = 10 * np.log10(eb)
    floor = np.percentile(db, 20); top = np.percentile(db, 99.7)
    thr = max(floor + 12, top - 14)
    on = db > thr
    # merge gaps shorter than 120 ms
    ev = []; i = 0
    while i < nfr:
        if on[i]:
            j = i
            gap = 0; k = i
            while k < nfr and gap <= 12:
                if on[k]: j = k; gap = 0
                else: gap += 1
                k += 1
            ev.append((i, j)); i = j + 1
        else: i += 1
    res = []
    for a, b in ev:
        dur = (b - a + 1) / 100
        if dur < 0.12: continue
        seg = slice(a, b + 1)
        res.append({'t0': round(a / 100, 2), 'dur': round(dur, 2), 'peak': round(float(db[seg].max() - top), 1), 'snr': round(float(db[seg].mean() - floor), 1),
                    'cen': int(np.average(cen[seg], weights=eb[seg])), 'lowratio': round(float(10 * np.log10(el[seg].sum() / eb[seg].sum())), 1)})
    out[fn] = {'len': round(len(x) / sr, 1), 'floor': round(float(floor), 1), 'top': round(float(top), 1), 'events': res}
    print(f"\n{fn}  len {len(x)/sr:.1f}s  floor {floor:.0f} dB  top {top:.0f} dB  range {top-floor:.0f}  events {len(res)}")
    for e in res[:40]:
        print(f"   t={e['t0']:7.2f}  dur={e['dur']:5.2f}  peak={e['peak']:5.1f}  snr={e['snr']:5.1f}  centroid={e['cen']:5d} Hz  low/band={e['lowratio']:6.1f} dB")
json.dump(out, open(sys.argv[2], 'w'), indent=1)
