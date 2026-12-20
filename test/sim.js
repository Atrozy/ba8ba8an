// Headless simulation of the brains: hours of bird life in seconds, looking for crashes, bad numbers and broken rules.
// usage: node test/sim.js [seed] [hours] [species,species]
globalThis.K = {};
require('../renderer/bird.js');
require('../renderer/world.js');
require('../renderer/audio.js');
require('../renderer/brain.js');
const K = globalThis.K;
let seed = +(process.argv[2] || 1);
Math.random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const hours = +(process.argv[3] || 3);
const flock = (process.argv[4] || 'grey,quaker').split(',').filter((id) => K.SPECIES[id]).slice(0, 2);
const U = 1;                                   // pixels per unit for the grey (medium size)

const displays = [{ x: 0, y: 0, w: 1920, h: 1080, wx: 0, wy: 0, ww: 1920, wh: 1032 }, { x: 1920, y: 0, w: 1920, h: 1080, wx: 1920, wy: 0, ww: 1920, wh: 1032 }];
let windows = [
  { id: 'a', x: 300, y: 220, w: 900, h: 600, perch: true },
  { id: 'b', x: 900, y: 400, w: 700, h: 500, perch: true },
  { id: 'c', x: -8, y: -8, w: 1936, h: 1048, perch: true },   // maximised
  { id: 'd', x: 2200, y: 300, w: 800, h: 500, perch: true },
];
const cagePerch = { id: 'cage', kind: 'cage', winId: null, y: 1032 - 70, x1: 1700, x2: 1814 };
// the rest of the cage, worked out from its perch the way the app does it
const cageGeo = () => { const cx = (cagePerch.x1 + cagePerch.x2) / 2; return { cx, hw: (cagePerch.x2 - cagePerch.x1) / 2 + 13, top: cagePerch.y - 104 }; };
const cageRoof = () => { const g = cageGeo(); return { id: 'cagetop', kind: 'cagetop', winId: null, y: g.top - 22, x1: g.cx - g.hw * 0.7, x2: g.cx + g.hw * 0.7, arch: { cx: g.cx, hw: g.hw, top: g.top - 2.2, h: 24 } }; };
const shared = { settings: { sound: true, words: true, screams: 'often', mischief: true, typingBob: true, music: true }, stats: {} };
const counts = {}; let treat = null; const acts = {};
const cursor = { x: 500, y: 500, down: false, speed: 0, still: 0 };
let now = Date.now(); let t = 0; const dt = 1 / 60;
let talkUntil = 0; let talker = null;

const birds = flock.map((id, i) => {
  const sp = K.SPECIES[id];
  const bird = { name: sp.label, words: [{ text: 'Hello' }, { text: 'صباح الخير' }, { text: sp.label }] };
  const me = { id, sp, bird };
  const host = {
    say: (text) => { counts.say = (counts.say || 0) + 1; if (typeof text !== 'string' || !text) throw new Error('bad say'); talker = me; talkUntil = now + 1400; return 1; },
    sfx: (n) => { counts['sfx:' + n] = (counts['sfx:' + n] || 0) + 1; if (!K.Audio[n]) throw new Error('no sfx ' + n); },
    whistle: (notes) => ({ starts: notes.map((_, j) => j * 0.2), duration: notes.length * 0.2 }),
    scream: () => { counts.scream = (counts.scream || 0) + 1; return 1.2; },
    talking: () => !!talker && talker !== me && now < talkUntil,
    particle: (k) => { counts['p:' + k] = (counts['p:' + k] || 0) + 1; },
    setCursor: (x, y) => { counts.setCursor = (counts.setCursor || 0) + 1; if (!isFinite(x + y)) throw new Error('NaN cursor'); cursor.x = x; cursor.y = y; },
    takeTreat: () => { const k = treat && treat.kind; treat = null; return k; },
    saveSoon: () => {},
    introDone: () => { counts.introDone = (counts.introDone || 0) + 1; },
  };
  const b = new K.Brain({ state: shared, bird, species: sp, id, host, scale: U * sp.scale, intro: i === 0 ? 'full' : null });
  me.b = b;
  me.slot = cagePerch.x1 + ((i + 0.5) * (cagePerch.x2 - cagePerch.x1)) / flock.length;
  b.mode = 'perch'; b.perch = { kind: 'cage', dx: me.slot - cagePerch.x1 }; b.x = me.slot; b.y = cagePerch.y;
  return me;
});

let cageOpen = false; let door = 0; let closedFor = 0; let perches = [];
const evs = ['call', 'dance', 'sing', 'lap', 'home', 'nap', 'speak', 'steal', 'poke', 'pet', 'flee', 'scream', 'reply'];
let maxOff = 0; let outWhileShut = 0; let crowd = 0; let crowdMax = 0; let outTime = 0; let footMax = 0;
// shut in they sleep; an opening door wakes them with a stretch before they leave
let awakeShut = 0; let wakeUps = 0; let noStretch = 0; let opens = 0; let shutTime = 0; let asleepShut = 0;
const IDLE = new Set(['look', 'vibe', 'watch', 'preen', 'scratch', 'stretch', 'shake', 'peck', 'yawn', 'fly', 'chatter', 'beg', 'groove']);
let climbs = 0; let climbed = 0; let climbMax = 0; let roofTime = 0;
const climb0 = K.Brain.prototype.climbOut;
K.Brain.prototype.climbOut = function* () { climbs++; yield* climb0.call(this); if (this.mode === 'perch' && this.perch && this.perch.kind === 'cagetop') climbed++; };
const wake0 = K.Brain.prototype.wakeUp;
K.Brain.prototype.wakeUp = function* () { wakeUps++; this.owesStretch = false; yield* wake0.call(this); };
const emitAll = (ev, f) => birds.forEach((m, i) => m.b.emit(ev, f ? f(i) : undefined));

for (let i = 0; i < hours * 3600 * 60; i++) {
  t += dt; now += dt * 1000;
  if (i % 12 === 0) {
    // windows get dragged, closed and reopened
    if (Math.random() < 0.01) { const w = windows[Math.floor(Math.random() * windows.length)]; w.x += (Math.random() - 0.5) * 300; w.y = Math.max(-8, Math.min(900, w.y + (Math.random() - 0.5) * 200)); }
    if (Math.random() < 0.002) windows.reverse();
    if (Math.random() < 0.001 && windows.length > 1) windows.pop();
    if (Math.random() < 0.001 && windows.length < 5) windows.push({ id: 'n' + i, x: Math.random() * 3000, y: 100 + Math.random() * 700, w: 400 + Math.random() * 600, h: 300, perch: true });
    // the cage gets dragged along the taskbar too
    if (Math.random() < 0.0015) { const dx = (Math.random() - 0.5) * 400; cagePerch.x1 += dx; cagePerch.x2 += dx; }
    perches = K.World.computePerches(windows, displays, { headroom: 104 * U, minWidth: 46 * U, inset: 14 }).concat([cagePerch, cageRoof()]);
  }
  // the door: opened and shut every few minutes
  if (Math.random() < (cageOpen ? 0.00006 : 0.00015)) {
    cageOpen = !cageOpen;
    if (cageOpen) opens++;
    for (const m of birds) m.b.owesStretch = cageOpen && m.b.caged && m.b.sleeping && m.b.actName === 'sleep' && m.b.quietUntil <= now;
    emitAll(cageOpen ? 'cageOpened' : 'cageClosed', (k) => ({ late: k > 0 }));
  }
  const anyOut = birds.some((m) => !m.b.caged);
  const target = cageOpen || anyOut ? 1 : 0;
  door = target > door ? Math.min(1, door + dt * 2.4) : Math.max(0, door - dt * 2.4);
  const ready = cageOpen && door > 0.9;

  const cm = Math.random() < 0.3;
  const ox = cursor.x, oy = cursor.y;
  if (cm && Math.floor(t / 20) % 2 === 0) { cursor.x = Math.max(0, Math.min(3839, cursor.x + (Math.random() - 0.5) * 40)); cursor.y = Math.max(0, Math.min(1079, cursor.y + (Math.random() - 0.5) * 40)); }
  const sp = Math.hypot(cursor.x - ox, cursor.y - oy) / dt;
  cursor.speed = sp; cursor.still = sp > 1 ? 0 : cursor.still + dt;
  const typingNow = Math.floor(t / 37) % 3 === 0;
  const keys = typingNow && Math.random() < 0.12 ? 1 : 0;
  const base = {
    now, cursor, displays, bounds: { x: 0, y: 0, w: 3840, h: 1032 },
    winById: (id) => windows.find((w) => w.id === id) || null,
    keys, userIdle: Math.floor(t / 900) % 4 === 3 ? (t % 900) : 0,
    hour: Math.floor(t / 3600 * 6) % 24, music: { on: Math.floor(t / 400) % 5 === 4, onset: Math.random() < 0.03, bpm: 118 },
    real: true, cageOpen, cageReady: ready, flock: birds.length, cageGeo: cageGeo(),
  };
  const pickBird = () => birds[Math.floor(Math.random() * birds.length)];
  if (Math.random() < 0.0008) pickBird().b.emit(evs[Math.floor(Math.random() * evs.length)]);
  if (Math.random() < 0.0002) {
    const m = pickBird();
    if (!(m.b.caged && !(cageOpen && door > 0.5)) && !birds.some((q) => q.rel)) { m.b.emit('grab', { ox: 0, oy: 5 }); m.rel = t + 1 + Math.random() * 3; }
  }
  for (const m of birds) if (m.rel && t > m.rel) { m.rel = 0; m.b.emit('release'); }
  if (!treat && Math.random() < 0.0003) {
    const pool = perches.filter((p) => p.kind !== 'cage');
    const p = pool[Math.floor(Math.random() * pool.length)];
    const free = birds.filter((m) => !(m.b.caged && !ready));
    if (p && free.length) { const m = free[Math.floor(Math.random() * free.length)]; treat = { kind: 'seed', x: (p.x1 + p.x2) / 2, y: p.y - 7, state: 'landed', perch: p, eater: m.id }; m.b.emit('treat'); }
  }
  if (Math.random() < 0.00005) (birds.find((m) => !(m.b.caged && !cageOpen)) || birds[0]).b.emit('announce', { text: "Time's up!", repeat: 2 });
  if (Math.random() < 0.00003) emitAll('quiet', () => ({ until: now + 60000 }));
  if (Math.random() < 0.0001) { const m = pickBird(); m.b.emit('learn', { text: 'New word' }); }

  for (const m of birds) {
    const b = m.b;
    const others = [];
    let busy = birds.some((q) => q.rel);
    for (const o of birds) {
      if (o === m) continue;
      others.push({ id: o.id, s: o.b.s, key: o.b.mode === 'perch' ? K.perchKey(o.b.perch) : '', x: o.b.x, goalKey: o.b.goal ? o.b.goal.key : null, goalX: o.b.goal ? o.b.goal.x : 0 });
      if (o.b.mode === 'cursor' || o.b.actName === 'steal' || o.b.actName === 'comeHere') busy = true;
    }
    m.slot = cagePerch.x1 + ((birds.indexOf(m) + 0.5) * (cagePerch.x2 - cagePerch.x1)) / birds.length;
    const env = Object.assign({}, base, {
      perches: b.caged && !ready ? [cagePerch] : perches, slotX: m.slot, others, cursorBusy: busy,
      treat: treat && treat.eater === m.id ? treat : null,
    });
    const wasIn = b.caged;
    const o = b.update(dt, env);
    if (wasIn && !b.caged && !b.owesStretch) {} else if (!b.caged) b.owesStretch = b.owesStretch && wasIn;
    if (wasIn && !b.caged && b.owesStretch && b.mode !== 'held' && !['comeHere', 'announce', 'startled', 'onCursor'].includes(b.actName)) { noStretch++; b.owesStretch = false; console.log('left without a stretch', m.id, b.actName, JSON.stringify(b.trace.slice(-4))); }
    if (b.caged && !cageOpen && door === 0 && closedFor > 20) {
      shutTime += dt;
      if (b.sleeping) asleepShut += dt;
      if (IDLE.has(b.actName)) { awakeShut += dt; if (Math.floor(awakeShut * 60) % 300 === 1) console.log('awake behind a shut door:', m.id, b.actName, JSON.stringify(b.trace.slice(-4))); }
    }
    b.climbT = b.mode === 'climb' ? (b.climbT || 0) + dt : 0;
    if (b.climbT > climbMax) { climbMax = b.climbT; if (Math.abs(b.climbT - 12) < dt / 2) console.log('long climb', m.id, b.actName, JSON.stringify(b.trace.slice(-3))); }
    if (b.mode === 'perch' && b.perch && b.perch.kind === 'cagetop') roofTime += dt;
    const key = m.id + ':' + b.actName;
    acts[key] = (acts[key] || 0) + 1;
    for (const k in o) if (typeof o[k] === 'number' && !isFinite(o[k])) throw new Error('NaN pose ' + k + ' in ' + b.actName + ' at ' + t);
    if (!isFinite(b.x + b.y)) throw new Error('NaN position in ' + b.actName + ' at ' + t);
    const off = Math.max(-b.x, b.x - 3840, 60 - b.y, b.y - 1040);
    if (off > maxOff) { maxOff = off; if (off > 40) console.log('off-screen', off.toFixed(0), m.id, b.actName, b.x.toFixed(0), b.y.toFixed(0), b.mode); }
    footMax = Math.max(footMax, Math.abs(o.nfX || 0), Math.abs(o.ffX || 0));
    if (!b.caged) outTime += dt;
  }
  // rules
  closedFor = cageOpen ? 0 : closedFor + dt;
  if (closedFor > 25 && birds.some((m) => !m.b.caged && m.b.mode !== 'held' && !m.rel)) {
    outWhileShut += dt;
    if (outWhileShut > 0 && Math.floor(outWhileShut * 60) % 600 === 1) {
      const m = birds.find((q) => !q.b.caged);
      console.log('still out with the door shut:', m.id, m.b.actName, m.b.mode, 'for', closedFor.toFixed(0), 's', JSON.stringify(m.b.trace.slice(-4)));
    }
  }
  if (birds.length > 1) {
    const [a, c] = birds;
    if (a.b.mode === 'perch' && c.b.mode === 'perch' && K.perchKey(a.b.perch) === K.perchKey(c.b.perch) && Math.abs(a.b.x - c.b.x) < 22 * (a.b.s + c.b.s)) {
      crowd += dt; crowdMax = Math.max(crowdMax, crowd);
      if (process.env.CROWD && Math.abs(crowd - 3) < dt / 2) console.log('crowding at', t.toFixed(0), K.perchKey(a.b.perch), a.b.actName, a.b.x.toFixed(0), c.b.actName, c.b.x.toFixed(0), 'cage', cagePerch.x1.toFixed(0), cagePerch.x2.toFixed(0), JSON.stringify(a.b.trace.slice(-3)), JSON.stringify(c.b.trace.slice(-3)));
    } else crowd = 0;
  }
}
const tot = Object.values(acts).reduce((a, c) => a + c, 0) / birds.length;
console.log('ok seed', process.argv[2] || 1, 'sim', hours, 'h', flock.join('+'), ' max off-screen px', maxOff.toFixed(0),
  ' out with door shut', outWhileShut.toFixed(0) + ' s', ' longest crowding', crowdMax.toFixed(1) + ' s',
  ' time out of the cage', (100 * outTime / (t * birds.length)).toFixed(0) + '%', ' foot reach', footMax.toFixed(1));
console.log(' shut in: idling awake', awakeShut.toFixed(0) + ' s,', 'asleep', (100 * asleepShut / Math.max(1, shutTime)).toFixed(0) + '% of the time;',
  ' door opened', opens, 'times, wake-up stretches', wakeUps + ', left without one', noStretch);
console.log(' climbs out started', climbs + ', reached the top', climbed + ', longest', climbMax.toFixed(1) + ' s on the bars,', 'on top of the cage', (100 * roofTime / (t * birds.length)).toFixed(1) + '% of the time');
for (const m of birds) {
  console.log(' ' + m.id + ': ' + Object.entries(acts).filter(([k]) => k.startsWith(m.id + ':')).sort((a, c) => c[1] - a[1])
    .map(([k, v]) => k.split(':')[1] + ' ' + (100 * v / tot).toFixed(1) + '%').join(', '));
}
console.log(JSON.stringify(counts)); console.log(JSON.stringify(shared.stats));
