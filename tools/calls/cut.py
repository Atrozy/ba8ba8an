# Cut, clean and normalise each chosen clip; write OGGs, spectrogram pictures and a measurements file.
import sys, json, subprocess, os, re, wave
import numpy as np
raw, tools, out, spec = sys.argv[1:5]
clips = json.load(open(os.path.join(tools, 'clips.json')))
res = []
for c in clips:
    pre, post = 0.07, 0.20
    t0 = max(0, c['t'] - pre); dur = c['d'] + pre + post
    src = os.path.join(raw, c['src'])
    af = [f"highpass=f={c['hp']}", "lowpass=f=12000"]
    if c['nr']: af.append(f"afftdn=nr={c['nr']}:nf=-45")
    af += ["afade=t=in:st=0:d=0.03", f"afade=t=out:st={dur-0.14:.3f}:d=0.14"]
    tmp = os.path.join(out, c['id'] + '.tmp.wav')
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-ss', f'{t0:.3f}', '-t', f'{dur:.3f}', '-i', src, '-ac', '1', '-ar', '44100', '-af', ','.join(af), tmp], check=True)
    w = wave.open(tmp); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768; w.close()
    peak = float(np.abs(x).max()) or 1e-6
    g = 10 ** (-2.5 / 20) / peak
    y = x * g
    # loudness of the loudest 400 ms, to even the clips out at play time
    n = int(0.4 * 44100); e = np.convolve(y ** 2, np.ones(n) / n, 'valid') if len(y) > n else np.array([np.mean(y ** 2)])
    loud = float(np.sqrt(e.max()))
    final = os.path.join(out, c['id'] + '.ogg')
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', tmp, '-af', f'volume={g:.4f}', '-c:a', 'libvorbis', '-q:a', '5', final], check=True)
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', final, '-lavfi', 'showspectrumpic=s=360x180:legend=0:scale=log:stop=10000:drange=70', os.path.join(spec, c['id'] + '.png')], check=True)
    os.remove(tmp)
    pr = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', final], capture_output=True, text=True)
    res.append(dict(c, dur=round(float(pr.stdout.strip()), 2), loud=round(loud, 3), gainApplied=round(g, 2), bytes=os.path.getsize(final)))
    print(c['id'], c['label'], 'dur', res[-1]['dur'], 'loud', res[-1]['loud'], 'srcgain x%.1f' % g, res[-1]['bytes'], 'bytes')
json.dump(res, open(os.path.join(tools, 'measured.json'), 'w'), indent=1)
