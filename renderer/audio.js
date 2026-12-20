// ba8ba8an — sounds. The small everyday noises (chirps, clicks, wing flaps,
// whistled tunes) are synthesised here with WebAudio, a little differently for
// each species. The loud calls are real recordings (see assets/calls/CREDITS.md).
// Nobody talks: words only ever appear as text above a bird's head.
(function () {
  'use strict';
  const ownDur = {};
  const MAX_OWN = 8;
  const K = (globalThis.K = globalThis.K || {});

  let ctx = null;
  let master = null;
  const st = { sound: true, volume: 0.45, quiet: false };

  function ac() {
    if (ctx) return ctx;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = st.volume;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; }
    return ctx;
  }
  const can = () => st.sound && !st.quiet && ac() && ctx.state !== 'closed';

  function env(g, t0, a, d, peak) {
    g.gain.cancelScheduledValues(t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  // one whistled / chirped tone gliding f0 -> f1
  function tone(f0, f1, dur, opts) {
    if (!can()) return;
    opts = opts || {};
    const t0 = ctx.currentTime + (opts.delay || 0);
    const o = ctx.createOscillator();
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(f0, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
    if (opts.vibrato) {
      const l = ctx.createOscillator();
      const lg = ctx.createGain();
      l.frequency.value = opts.vibrato;
      lg.gain.value = f0 * 0.018;
      l.connect(lg); lg.connect(o.frequency);
      l.start(t0); l.stop(t0 + dur + 0.05);
    }
    const g = ctx.createGain();
    env(g, t0, Math.min(0.02, dur * 0.25), dur, opts.gain || 0.22);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.08);
  }

  // a harsh, buzzy note: a sawtooth glide, chopped by a fast tremolo, through a band-pass
  function rasp(f0, f1, f2, dur, o) {
    if (!can()) return;
    const t0 = ctx.currentTime + (o.delay || 0);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f0, t0);
    osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.25);
    osc.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    const am = ctx.createOscillator();
    am.frequency.value = o.am || 70;
    const amg = ctx.createGain();
    amg.gain.value = (o.gain || 0.2) * 0.5;
    const g = ctx.createGain();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = o.bp || 2100; bp.Q.value = o.q || 1.6;
    env(g, t0, 0.012, dur, o.gain || 0.2);
    am.connect(amg); amg.connect(g.gain);
    osc.connect(bp); bp.connect(g); g.connect(master);
    osc.start(t0); am.start(t0);
    osc.stop(t0 + dur + 0.08); am.stop(t0 + dur + 0.08);
  }

  function noise(dur, freq, q, gain, delay, type) {
    if (!can()) return;
    const t0 = ctx.currentTime + (delay || 0);
    const n = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = type || 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    env(g, t0, Math.min(0.012, dur * 0.3), dur, gain);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }

  // how each species' small noises are built
  const VOICES = {
    grey: { chirp: 'whistle', squawk: [820, 1500, 1050, 68, 2100, 0.24], semis: 0 },
    quaker: { chirp: 'chak', squawk: [1100, 1900, 1500, 95, 2600, 0.20], semis: 3 },
    ringneck: { chirp: 'keeak', squawk: [1500, 2600, 2000, 55, 3200, 0.26], semis: 5 },
    senegal: { chirp: 'tsweet', squawk: [1700, 2900, 2400, 120, 3400, 0.16], semis: 7 },
    conure: { chirp: 'kreet', squawk: [1900, 3100, 2500, 130, 3600, 0.18], semis: 6 },
  };
  const voice = (id) => VOICES[(K.SPECIES && K.SPECIES[id] && K.SPECIES[id].kind) || id] || VOICES.grey;
  const R = (a, b) => a + Math.random() * (b - a);

  const playing = new Set();

  const A = {
    VOICES,
    configure(o) {
      Object.assign(st, o);
      if (master) master.gain.value = st.volume;
      if (st.quiet || !st.sound) A.hush();
    },
    // the everyday contact chirp
    chirp(delay, id, soft) {
      const d = delay || 0;
      const k = soft ? 0.6 : 1;
      switch (voice(id).chirp) {
        case 'chak': {           // quaker: short raspy chatter
          const f = R(1500, 1900);
          rasp(f, f * 1.25, f * 1.05, 0.055, { delay: d, am: 85, bp: 2500, gain: 0.17 * k });
          rasp(f * 1.08, f * 1.3, f, 0.06, { delay: d + 0.085, am: 85, bp: 2500, gain: 0.15 * k });
          break;
        }
        case 'keeak': {          // ringneck: shrill two-part call
          const f = R(3200, 3700);
          tone(f, f * 1.14, 0.06, { delay: d, gain: 0.12 * k, type: 'triangle' });
          tone(f * 1.1, f * 0.76, 0.11, { delay: d + 0.06, gain: 0.12 * k, type: 'triangle' });
          break;
        }
        case 'tsweet': {         // senegal: thin rising whistle
          const f = R(3500, 4100);
          tone(f, f * 1.22, 0.07, { delay: d, gain: 0.11 * k });
          if (Math.random() < 0.5) tone(f * 1.05, f * 1.26, 0.06, { delay: d + 0.11, gain: 0.10 * k });
          break;
        }
        case 'kreet': {          // conure: quick high buzz
          const f = R(2700, 3200);
          rasp(f, f * 1.2, f * 1.1, 0.085, { delay: d, am: 115, bp: 3300, q: 2, gain: 0.15 * k });
          break;
        }
        default: {               // grey: a clean two-note whistle
          const f = R(2300, 3200);
          tone(f, f * 1.35, 0.07, { delay: d, gain: 0.16 * k });
          tone(f * 1.3, f * 0.95, 0.09, { delay: d + 0.065, gain: 0.14 * k });
        }
      }
    },
    // the little noise that goes with a word bubble
    mumble(text, id) {
      const n = Math.max(1, Math.min(3, Math.round(Array.from(String(text)).length / 5)));
      for (let i = 0; i < n; i++) A.chirp(i * 0.17, id, true);
      return n * 0.17;
    },
    peep(delay) { tone(3100, 3500, 0.06, { delay, gain: 0.10 }); },
    squawk(delay, id) {
      const q = voice(id).squawk;
      rasp(q[0], q[1], q[2], q[5], { delay, am: q[3], bp: q[4], gain: 0.20 });
    },
    click(delay) { noise(0.018, 3800, 2.5, 0.18, delay); },
    latch(delay) { noise(0.014, 2400, 5, 0.16, delay); noise(0.02, 5200, 6, 0.10, (delay || 0) + 0.05); },
    flap(delay) { noise(0.085, 420, 0.8, 0.16, delay, 'lowpass'); },
    crunch(delay) { noise(0.03, 2600, 3, 0.14, delay); noise(0.025, 1700, 2, 0.10, (delay || 0) + 0.04); },
    purr() { for (let i = 0; i < 5; i++) noise(0.02, 1500 + Math.random() * 500, 4, 0.05, i * 0.085); },
    // a short whistled phrase; `notes` = [[semitones above A5, beats], ...]
    whistle(notes, beat, id) {
      beat = beat || 0.19;
      const up = Math.pow(2, voice(id).semis / 12);
      let t = 0;
      const out = [];
      for (const [semi, len] of notes) {
        if (semi !== null) {
          const f = 880 * up * Math.pow(2, semi / 12);
          tone(f * 0.97, f, len * beat * 0.92, { delay: t, gain: 0.17, vibrato: 6.5 });
          out.push(t);
        }
        t += len * beat;
      }
      return { starts: out, duration: t };
    },
    // play one of the recorded calls. `file` is relative to assets/calls/. Returns its length in seconds.
    // The user's own recordings come as file: addresses; their length is learnt the
    // first time they play, and anything long is cut off after MAX_OWN seconds.
    call(file, seconds, gain) {
      const own = /^file:/.test(file || '');
      const dur = Math.min(seconds || ownDur[file] || (own ? 2.5 : 1), own ? MAX_OWN : 60);
      if (!st.sound || st.quiet || !file || typeof Audio === 'undefined') return dur;
      try {
        const a = new Audio(own ? file : '../assets/calls/' + file);
        if (own) {
          a.onloadedmetadata = () => { if (isFinite(a.duration)) ownDur[file] = a.duration; };
          setTimeout(() => { try { a.pause(); } catch (e) {} playing.delete(a); }, MAX_OWN * 1000);
        }
        a.volume = Math.max(0, Math.min(1, st.volume * (gain || 1) * 1.5));
        playing.add(a);
        a.onended = a.onerror = () => playing.delete(a);
        const p = a.play();
        if (p && p.catch) p.catch(() => playing.delete(a));
      } catch (e) { /* no audio here */ }
      return dur;
    },
    hush() {
      for (const a of playing) { try { a.pause(); } catch (e) {} }
      playing.clear();
    },
  };

  // a few original whistle phrases
  A.TUNES = [
    [[0, 1], [4, 1], [7, 1], [12, 2], [null, 1], [7, 1], [9, 2]],
    [[12, 1], [9, 1], [7, 2], [null, 1], [4, 1], [7, 1], [5, 1], [2, 2]],
    [[2, 1], [5, 1], [9, 1], [5, 1], [10, 2], [9, 1], [5, 2]],
    [[7, 0.5], [9, 0.5], [7, 0.5], [9, 0.5], [12, 2], [null, 0.5], [16, 1], [12, 2]],
    [[0, 2], [7, 1], [5, 1], [3, 1], [5, 1], [0, 3]],
  ];

  K.Audio = A;
})();
