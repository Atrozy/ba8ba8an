// Does the music ear tell a beat from speech? Feeds it synthetic loudness envelopes.
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../renderer/app.js', 'utf8');
const m = src.match(/const ear = \{[\s\S]*?\n  \};/);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v); const lerp = (a, b, t) => a + (b - a) * t;
const makeEar = new Function('clamp', 'lerp', m[0] + '; return ear;');
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
function run(name, levelAt, secs) {
  const ear = makeEar(clamp, lerp); const dt = 1 / 30; let onT = 0; let first = null;
  for (let t = 0; t < secs; t += dt) { ear.feed(levelAt(t), dt); if (ear.on) { onT += dt; if (first === null) first = t; } }
  console.log(name.padEnd(34), 'dancing', (100 * onT / secs).toFixed(0).padStart(3) + '% of the time', 'first at', first === null ? '-' : first.toFixed(1) + 's', 'bpm', ear.bpm.toFixed(0));
}
const beat = (bpm, depth) => (t) => { const ph = (t * bpm / 60) % 1; return 0.18 + depth * Math.exp(-ph * 9) + rnd() * 0.03; };
run('steady beat 120 bpm', beat(120, 0.5), 60);
run('steady beat 95 bpm, soft', beat(95, 0.25), 60);
run('fast beat 150 bpm', beat(150, 0.45), 60);
// speech: bursts of random length with random pauses
let sp = { until: 0, on: false, lvl: 0 };
run('speech-like bursts', (t) => { if (t >= sp.until) { sp.on = !sp.on; sp.until = t + (sp.on ? 0.12 + rnd() * 0.5 : 0.05 + rnd() * 0.7); sp.lvl = 0.15 + rnd() * 0.4; } return sp.on ? sp.lvl * (0.7 + rnd() * 0.3) : 0.005; }, 120);
run('silence', () => 0, 30);
run('constant hum', () => 0.3, 30);
run('notification pings', (t) => (t % 7 < 0.3 ? 0.5 : 0), 60);
