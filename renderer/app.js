// ba8ba8an — the stage. Glues the birds' brains to the screen: drawing, word
// bubbles, treats, the cage, mouse interaction, and messages to/from the main process.
(function () {
  'use strict';
  const K = (globalThis.K = globalThis.K || {});
  const W = K.World;
  const api = window.kasuku;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const SIZES = { small: 0.8, medium: 1, large: 1.25 };   // pixels per unit for the African grey; the others are smaller

  // canvas box around a bird, in bird units
  const BOX = { w: 330, h: 320, ox: 165, oy: 215 };

  const S = {
    ready: false,
    bounds: { x: 0, y: 0, w: 1920, h: 1032 },
    displays: [],
    windows: [],
    winMap: new Map(),
    perches: [],
    cursor: { x: 0, y: 0, down: false, speed: 0, still: 0 },
    rawCursor: null,
    keys: 0,
    userIdle: 0,
    peak: 0,
    music: { on: false, onset: false, bpm: 0 },
    treat: null,
    vnow: Date.now(),
    real: true,
    interactive: null,
    tracked: [],
    trackKey: '',
    s: 0,
    state: null,
    shared: { settings: {}, stats: {} },
    calls: {},
    particles: [],
    timers: [],
    talker: null,
    talkUntil: 0,
    replyAfter: 0,
    mouse: { down: false, actor: null, moved: 0, downAt: 0, grabbed: false, x: 0, y: 0, cage: null, button: 0 },
    paused: false,
  };
  const actors = [];      // the birds that are out of the box: { id, sp, s, brain, canvas, ctx, bubble, ... }
  const cage = { G: null, cx: 0, floor: 0, box: null, perch: null, roof: null, geo: null, open: false, door: 0, drawn: -1, pw: 0, ph: 0 };

  // ------------------------------------------------------------ DOM
  const el = (tag, id, css) => {
    const e = document.createElement(tag);
    if (id) e.id = id;
    if (css) e.style.cssText = css;
    document.body.appendChild(e);
    return e;
  };
  const style = document.createElement('style');
  style.textContent = `
    html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; background: transparent;
      user-select: none; -webkit-user-select: none; font-family: "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; }
    .layer { position: absolute; left: 0; top: 0; pointer-events: none; will-change: transform; }
    .bird { filter: drop-shadow(0 1.5px 2.5px rgba(0,0,0,.38)); z-index: 5; }
    .bird.in { z-index: 2; }
    #cageBack { z-index: 1; filter: drop-shadow(0 2px 3px rgba(0,0,0,.35)); }
    #cageFront { z-index: 3; filter: drop-shadow(0 1.5px 2px rgba(0,0,0,.3)); }
    #treat { z-index: 4; filter: drop-shadow(0 1.5px 2px rgba(0,0,0,.35)); }
    #fx { z-index: 6; }
    .bubble { z-index: 7; max-width: 240px; padding: 7px 13px 8px; border-radius: 16px; background: #fffdf7; color: #2b2d33;
      font-size: 15px; line-height: 1.3; font-weight: 600; box-shadow: 0 3px 12px rgba(0,0,0,.28), 0 0 0 1.5px rgba(40,42,48,.85);
      opacity: 0; transition: opacity .16s ease; white-space: pre-wrap; text-align: center; }
    .bubble.on { opacity: 1; }
    .bubble.hint { background: #fff3c4; }
    .bubble::after { content: ""; position: absolute; left: var(--tail, 50%); bottom: -7px; width: 12px; height: 12px;
      margin-left: -6px; background: inherit; transform: rotate(45deg); box-shadow: 1.5px 1.5px 0 0 rgba(40,42,48,.85); }
    .bubble.below::after { bottom: auto; top: -7px; box-shadow: -1.5px -1.5px 0 0 rgba(40,42,48,.85); }
    .p { position: absolute; left: 0; top: 0; pointer-events: none; will-change: transform, opacity; font-weight: 700;
      text-shadow: 0 1px 2px rgba(0,0,0,.45); }
    .p.note { color: #ffd45e; font-size: 20px; }
    .p.z { color: #dfe7ff; font-size: 16px; font-style: italic; }
    .p.heart { color: #ff5a6e; font-size: 17px; }
    .p.crumb { width: 4px; height: 4px; border-radius: 50%; background: #c9a36b; box-shadow: 0 0 0 1px rgba(60,40,20,.5); }
  `;
  document.head.appendChild(style);

  const cageBackC = el('canvas', 'cageBack');
  cageBackC.className = 'layer';
  const cageFrontC = el('canvas', 'cageFront');
  cageFrontC.className = 'layer';
  const treatC = el('canvas', 'treat');
  treatC.className = 'layer';
  const fx = el('div', 'fx');
  fx.className = 'layer';
  const tctx = treatC.getContext('2d');
  const dpr = () => Math.max(1, Math.min(3, window.devicePixelRatio || 1));

  function sizeActor(a) {
    const d = dpr();
    a.s = S.s * a.sp.scale;
    if (a.brain) a.brain.s = a.s;
    K.setBirdScale(a.s * d, a.id);
    a.canvas.width = Math.ceil(BOX.w * a.s * d);
    a.canvas.height = Math.ceil(BOX.h * a.s * d);
    a.sig = '';                       // resizing wipes the canvas: paint again
    a.canvas.style.width = BOX.w * a.s + 'px';
    a.canvas.style.height = BOX.h * a.s + 'px';
  }
  function sizeTreat() {
    const d = dpr();
    treatC.width = Math.ceil(40 * S.s * d);
    treatC.height = Math.ceil(40 * S.s * d);
    treatC.style.width = 40 * S.s + 'px';
    treatC.style.height = 40 * S.s + 'px';
    treatC.style.display = 'none';
  }

  // ------------------------------------------------------------ the cage
  function buildCage() {
    // big enough for the longest tail and the tallest bird in the flock
    let tail = 40;
    let tall = 80;
    for (const a of actors) {
      tail = Math.max(tail, a.sp.tailDrop * a.sp.scale);
      tall = Math.max(tall, 106 * a.sp.scale);
    }
    const G = (cage.G = K.Cage.geom(tail, tall, actors.length > 1 ? 184 : 140));
    const d = dpr();
    cage.pw = (G.W + G.pad * 2 + 18) * S.s;
    cage.ph = (G.height + 10) * S.s;
    for (const c of [cageBackC, cageFrontC]) {
      c.width = Math.ceil(cage.pw * d);
      c.height = Math.ceil(cage.ph * d);
      c.style.width = cage.pw + 'px';
      c.style.height = cage.ph + 'px';
    }
    cage.drawn = -1;
    const g = cageBackC.getContext('2d');
    g.setTransform(d * S.s, 0, 0, d * S.s, (cage.pw / 2) * d, (cage.ph - 4 * S.s) * d);
    K.Cage.drawBack(g, G);
  }
  function drawCageFront() {
    if (!cage.G || Math.abs(cage.drawn - cage.door) < 0.002) return;
    cage.drawn = cage.door;
    const d = dpr();
    const g = cageFrontC.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cageFrontC.width, cageFrontC.height);
    g.setTransform(d * S.s, 0, 0, d * S.s, (cage.pw / 2) * d, (cage.ph - 4 * S.s) * d);
    const e = cage.door * cage.door * (3 - 2 * cage.door);
    K.Cage.drawFront(g, cage.G, e);
  }
  function placeCage() {
    if (!S.displays.length || !cage.G) { cage.perch = null; cage.roof = null; cage.geo = null; cage.box = null; return; }
    const st = S.state.settings;
    const u = S.s;
    const G = cage.G;
    const half = (G.W / 2 + 8) * u;
    const room = half + G.pad * u;
    // cageX is the centre, in screen coordinates; keep it on some display's floor
    let cx = typeof st.cageX === 'number' ? st.cageX - S.bounds.x : S.displays[0].wx + S.displays[0].ww - room - 70 * u;
    const d = S.displays.find((q) => cx >= q.wx && cx < q.wx + q.ww) || S.displays[0];
    cx = clamp(cx, d.wx + room + 4, d.wx + d.ww - room - 4);
    const floor = d.wy + d.wh;
    cage.cx = cx;
    cage.floor = floor;
    const tf = `translate(${Math.round(cx - cage.pw / 2)}px, ${Math.round(floor - cage.ph + 4 * u)}px)`;
    cageBackC.style.transform = tf;
    cageFrontC.style.transform = tf;
    cage.box = { x: cx - half, y: floor - G.height * u, w: half * 2, h: G.height * u };
    cage.perch = { id: 'cage', kind: 'cage', winId: null, y: floor + G.perchY * u, x1: cx - G.perchX * u, x2: cx + G.perchX * u };
    // the arched top is a perch too (they climb up to it), and the corner posts are what they climb
    const hw = (G.W / 2) * u;
    const arch = { cx, hw, top: floor - (G.top + 2.2) * u, h: G.arch * u };
    cage.roof = { id: 'cagetop', kind: 'cagetop', winId: null, y: arch.top - arch.h * 0.9, x1: cx - hw * 0.7, x2: cx + hw * 0.7, arch };
    cage.geo = { cx, hw, top: floor - G.top * u };
  }
  // "Keep the cage behind my windows": the cage, and a bird in or on it, is cut away
  // wherever a window covers it, so it looks as if it stood on the desktop behind them
  const behind = () => !!S.state.settings.cageBehind;
  function uncovered(box) {
    let rs = [box];
    for (const w of S.windows) {
      const next = [];
      for (const r of rs) {
        const wb = w.y + w.h, wr = w.x + w.w, rb = r.y + r.h, rr = r.x + r.w;
        if (w.x >= rr || wr <= r.x || w.y >= rb || wb <= r.y) { next.push(r); continue; }
        if (w.y > r.y) next.push({ x: r.x, y: r.y, w: r.w, h: w.y - r.y });
        if (wb < rb) next.push({ x: r.x, y: wb, w: r.w, h: rb - wb });
        const y1 = Math.max(r.y, w.y), y2 = Math.min(rb, wb);
        if (w.x > r.x) next.push({ x: r.x, y: y1, w: w.x - r.x, h: y2 - y1 });
        if (wr < rr) next.push({ x: wr, y: y1, w: rr - wr, h: y2 - y1 });
      }
      rs = next;
      if (!rs.length) break;
    }
    return rs;
  }
  function clipTo(el, x, y, w, h, on) {
    let v = '';
    if (on && w > 0 && h > 0) {
      const rs = uncovered({ x, y, w, h });
      if (!rs.length) v = 'inset(100%)';
      else if (!(rs.length === 1 && rs[0].w === w && rs[0].h === h)) v = "path('" + rs.map((r) => `M${(r.x - x).toFixed(1)} ${(r.y - y).toFixed(1)}h${r.w.toFixed(1)}v${r.h.toFixed(1)}h${(-r.w).toFixed(1)}z`).join('') + "')";
    }
    if (el.clipWas !== v) { el.clipWas = v; el.style.clipPath = v; }
  }
  const onCage = (a) => a.brain.caged || (a.brain.perch && (a.brain.perch.kind === 'cage' || a.brain.perch.kind === 'cagetop'));
  const covered = (x, y) => behind() && S.windows.some((w) => x >= w.x && x < w.x + w.w && y >= w.y && y < w.y + w.h);
  function clipCage() {
    if (!cage.G) return;
    const x = Math.round(cage.cx - cage.pw / 2), y = Math.round(cage.floor - cage.ph + 4 * S.s);
    clipTo(cageBackC, x, y, cage.pw, cage.ph, behind());
    clipTo(cageFrontC, x, y, cage.pw, cage.ph, behind());
  }
  const cageReady = () => cage.open && cage.door > 0.9;
  function slotX(a) {
    const p = cage.perch;
    if (!p) return 0;
    const i = Math.max(0, actors.indexOf(a));
    const n = Math.max(1, actors.length);
    return p.x1 + ((i + 0.5) * (p.x2 - p.x1)) / n;
  }
  function seat(a) {
    // put a bird on its own place on the cage perch
    const p = cage.perch;
    if (!p || !a.brain) return;
    const x = slotX(a);
    const b = a.brain;
    b.mode = 'perch';
    b.perch = { kind: 'cage', dx: x - p.x1 };
    b.x = x;
    b.y = p.y;
    b.badPerch = 0;
  }
  function setCage(open) {
    open = !!open;
    if (cage.open === open) return;
    cage.open = open;
    K.Audio.latch();
    actors.forEach((a, i) => a.brain.emit(open ? 'cageOpened' : 'cageClosed', { late: i > 0 }));
    if (api.cage) api.cage(open);
  }

  // ------------------------------------------------------------ the flock
  function hostFor(a) {
    const quiet = () => a.brain && a.brain.quietUntil > S.vnow;
    return {
      say: (text, opts) => say(a, text, opts),
      sfx(name, arg) {
        if (quiet() || !K.Audio[name]) return;
        if (name === 'chirp' || name === 'squawk') K.Audio[name](arg, a.id); else K.Audio[name](arg);
        if (name === 'chirp') maybeReply(a);
      },
      whistle(notes) {
        if (quiet()) return { starts: notes.map((_, i) => i * 0.19), duration: notes.length * 0.19 };
        return K.Audio.whistle(notes, undefined, a.id);
      },
      // his loud call: the recording chosen for him, or a synthesised squawk
      scream() {
        if (quiet()) return 0.4;
        const list = S.calls[a.id] || [];
        const pick = (S.state.birds[a.id] || {}).call;
        let c = null;
        if (typeof pick === 'number' && list[pick]) c = list[pick];   // a saved choice whose recording is gone falls back to the mix
        else if (pick !== 'none' && list.length) {            // 'mix': a different recording each time
          const pool = list.filter((q) => !q.word);           // a recording tied to a word is not a scream
          let i = Math.floor(Math.random() * pool.length);
          if (pool.length > 1 && pool[i] === a.lastCall) i = (i + 1) % pool.length;
          a.lastCall = pool[i];
          c = pool[i] || null;
        }
        if (c) return K.Audio.call(c.file, c.dur, c.gain);
        K.Audio.squawk(0, a.id);
        return 0.35;
      },
      talking: () => !!S.talker && S.talker !== a && S.vnow < S.talkUntil,
      particle: (kind) => particle(a, kind),
      setCursor(x, y) { api.setCursor(x + S.bounds.x, y + S.bounds.y); },
      takeTreat() { const k = S.treat && S.treat.kind; S.treat = null; treatC.style.display = 'none'; return k; },
      saveSoon() { S.dirty = true; },
      introDone() { api.save({ introDone: true }); },
    };
  }
  function addActor(id) {
    const sp = K.SPECIES[id];
    if (!sp || actors.some((a) => a.id === id)) return null;
    const canvas = el('canvas');
    canvas.className = 'layer bird in';
    const bubble = el('div');
    bubble.className = 'layer bubble';
    bubble.setAttribute('dir', 'auto');
    const a = {
      id, sp, s: S.s * sp.scale, canvas, ctx: canvas.getContext('2d'), bubble, bubbleUntil: 0,
      pet: { dist: 0, t: 0, lx: 0, ly: 0 }, brain: null, inside: true,
    };
    sizeActor(a);
    actors.push(a);
    return a;
  }
  function removeActor(i) {
    const a = actors[i];
    a.canvas.remove();
    a.bubble.remove();
    if (S.mouse.actor === a) { S.mouse.actor = null; S.mouse.down = false; S.mouse.grabbed = false; }
    if (S.talker === a) S.talker = null;
    actors.splice(i, 1);
  }
  // make the birds on screen match the flock in the settings (one or two of the five species)
  function syncFlock(intro) {
    const want = (S.state.flock || ['grey']).filter((id) => K.SPECIES[id]).slice(0, 2);
    if (!want.length) want.push('grey');
    for (let i = actors.length - 1; i >= 0; i--) if (!want.includes(actors[i].id)) removeActor(i);
    const fresh = [];
    for (const id of want) if (!actors.some((a) => a.id === id)) fresh.push(addActor(id));
    actors.sort((a, b) => want.indexOf(a.id) - want.indexOf(b.id));
    buildCage();
    placeCage();
    for (const a of fresh) {
      const bird = S.state.birds[a.id] || (S.state.birds[a.id] = { name: a.sp.label, words: [] });
      a.brain = new K.Brain({
        state: S.shared, bird, species: a.sp, id: a.id, host: hostFor(a), scale: a.s,
        intro: intro && a === actors[0] ? intro : null,
      });
      if (S.state.moods && S.state.moods[a.id]) Object.assign(a.brain.mood, S.state.moods[a.id]);
      seat(a);
      if (cage.open) a.brain.emit('cageOpened', { late: true });
    }
    for (const a of actors) if (!fresh.includes(a) && a.brain.caged) seat(a);
    // in the cage two birds face each other; one alone looks out over the desktop
    for (const a of fresh) {
      const mid = actors.length > 1 ? cage.cx : S.bounds.w / 2;
      a.brain.face(mid - a.brain.x);
      a.brain.turnSquash = 0;
    }
    rebuildPerches();
  }

  // ------------------------------------------------------------ perches
  function rebuildPerches() {
    let big = 0.7;
    for (const a of actors) big = Math.max(big, a.sp.scale);
    const list = W.computePerches(S.windows, S.displays, { headroom: 104 * S.s * big, minWidth: 46 * S.s, inset: 14 });
    if (cage.perch) list.push(cage.perch);
    if (cage.roof) list.push(cage.roof);
    S.perches = list;
  }
  function setWindows(list) {
    S.windows = list;
    S.winMap = new Map(list.map((w) => [w.id, w]));
    for (const t of S.tracked) if (S.winMap.has(t.id)) Object.assign(S.winMap.get(t.id), t);
    rebuildPerches();
  }
  const later = (ms, fn) => S.timers.push({ at: S.vnow + ms, fn });

  // ------------------------------------------------------------ particles + bubbles
  function particle(a, kind) {
    const b = a.brain;
    if (onCage(a) && covered(b.x, b.y - 60 * a.s)) return;   // he is behind a window: nothing floats up in front of it
    if (!b) return;
    const s = a.s;
    const e = document.createElement('span');
    e.className = 'p ' + kind;
    if (kind === 'note') e.textContent = Math.random() < 0.5 ? '♪' : '♫';
    else if (kind === 'z') e.textContent = 'z';
    else if (kind === 'heart') e.textContent = '♥';
    fx.appendChild(e);
    const hx = b.x + b.anchors.head.x * s;
    const hy = b.y + b.anchors.head.y * s;
    const p = { e, kind, life: 0, max: 1.6, x: hx, y: hy - 14 * s, vx: (Math.random() - 0.5) * 30, vy: -38, g: 0 };
    if (kind === 'crumb') {
      p.x = b.x + b.facing * 48 * s; p.y = b.y - 12 * s;
      p.vx = (Math.random() - 0.5) * 80; p.vy = -40 - Math.random() * 40; p.g = 520; p.max = 0.9;
    } else if (kind === 'z') {
      p.x = hx + b.facing * 10 * s; p.vx = b.facing * 12; p.vy = -22; p.max = 2.4;
    } else if (kind === 'note') {
      p.x = hx + b.facing * 26 * s; p.vx = b.facing * (18 + Math.random() * 22); p.vy = -42;
    }
    S.particles.push(p);
    if (S.particles.length > 50) { const old = S.particles.shift(); old.e.remove(); }
  }
  function stepParticles(dt) {
    for (let i = S.particles.length - 1; i >= 0; i--) {
      const p = S.particles[i];
      p.life += dt;
      if (p.life >= p.max) { p.e.remove(); S.particles.splice(i, 1); continue; }
      p.vy += p.g * dt;
      p.x += p.vx * dt + (p.kind === 'crumb' ? 0 : Math.sin(p.life * 5 + i) * 10 * dt);
      p.y += p.vy * dt;
    }
  }
  function drawParticles() {
    for (const p of S.particles) {
      const a = p.life < 0.15 ? p.life / 0.15 : 1 - Math.max(0, (p.life - p.max * 0.6) / (p.max * 0.4));
      p.e.style.opacity = clamp(a, 0, 1).toFixed(2);
      p.e.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) scale(${(0.8 + p.life * 0.25).toFixed(2)})`;
    }
  }

  // a word appears above his head, silently, unless a recording is tied to it
  function say(a, text, opts) {
    opts = opts || {};
    const quiet = a.brain && a.brain.quietUntil > S.vnow;
    let dur = Math.max(0.8, Array.from(text).length * 0.08);
    // a word with a recording tied to it: the recording plays in place of the little chirp
    const rec = opts.sound && !quiet ? (S.calls[a.id] || []).find((q) => q.name === opts.sound) : null;
    if (rec) dur = Math.max(dur, K.Audio.call(rec.file, rec.dur, rec.gain));
    a.bubble.textContent = text;
    a.bubble.classList.toggle('hint', !!opts.hint);
    a.bubble.classList.add('on');
    a.bubbleUntil = S.vnow + Math.max(1.6, opts.sticky || dur + 1.3) * 1000;
    S.talker = a;
    S.talkUntil = S.vnow + (dur + 0.4) * 1000;
    return dur;
  }
  function placeBubble(a) {
    const b = a.brain;
    const bubble = a.bubble;
    if (a.bubbleUntil && S.vnow > a.bubbleUntil) { bubble.classList.remove('on'); a.bubbleUntil = 0; }
    if (!bubble.classList.contains('on')) return;
    const s = a.s;
    const bw = bubble.offsetWidth;
    const bh = bubble.offsetHeight;
    const hx = b.x + b.anchors.head.x * s;
    const top = b.y + (b.anchors.head.y - 26) * s;
    const d = b.displayAt(b.x, b.y - 20);
    const x = clamp(hx - bw / 2 + b.facing * 10 * s, d.x + 6, d.x + d.w - bw - 6);
    let y = top - bh - 12;
    const below = y < d.y + 4;
    if (below) y = b.y + 16;
    bubble.classList.toggle('below', below);
    bubble.style.setProperty('--tail', clamp(hx - x, 14, bw - 14) + 'px');
    bubble.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
  // the other bird sometimes answers a chirp
  function maybeReply(a) {
    if (actors.length < 2 || S.vnow < S.replyAfter || Math.random() > 0.3) return;
    S.replyAfter = S.vnow + 7000;
    const other = actors.find((o) => o !== a);
    later(350 + Math.random() * 500, () => { if (actors.includes(other)) other.brain.emit('reply'); });
  }

  // ------------------------------------------------------------ treats
  function giveTreat(kind) {
    S.treat = { kind, state: 'hand', x: S.cursor.x, y: S.cursor.y, vx: 0, vy: 0, perch: null, t: 0, told: 0, eater: null };
    treatC.style.display = 'block';
    const d = dpr();
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.clearRect(0, 0, treatC.width, treatC.height);
    tctx.setTransform(d * S.s * 1.45, 0, 0, d * S.s * 1.45, treatC.width / 2, treatC.height / 2);
    K.drawItem(tctx, kind, 0);
  }
  function stepTreat(dt) {
    const tr = S.treat;
    if (!tr) return;
    tr.t += dt;
    const k = S.s;
    if (tr.state === 'hand') {
      tr.x = S.cursor.x + 14;
      tr.y = S.cursor.y + 18;
      if (tr.t > 9 || (S.cursor.down && tr.t > 0.25)) { tr.state = 'falling'; tr.vy = 0; }
    } else if (tr.state === 'falling') {
      tr.vy += 1900 * dt;
      tr.y += tr.vy * dt;
      const p = W.perchBelow(S.perches.filter((q) => q.kind !== 'cage'), tr.x, tr.y - tr.vy * dt - 4);
      if (p && tr.y >= p.y - 7 * k) {
        tr.y = p.y - 7 * k;
        if (tr.vy > 260) { tr.vy = -tr.vy * 0.28; K.Audio.click(); }
        else { tr.state = 'landed'; tr.perch = p; tr.ref = p.kind === 'window' ? { id: p.winId, dx: tr.x - (S.winMap.get(p.winId) || { x: 0 }).x } : null; }
      }
      if (tr.y > S.bounds.h + 60) { S.treat = null; treatC.style.display = 'none'; return; }
    } else if (tr.state === 'landed') {
      if (tr.ref) {
        const w = S.winMap.get(tr.ref.id);
        const seg = w && S.perches.find((p) => p.kind === 'window' && p.winId === tr.ref.id && w.x + tr.ref.dx >= p.x1 - 4 && w.x + tr.ref.dx <= p.x2 + 4);
        if (!seg) { tr.state = 'falling'; tr.vy = 0; tr.perch = null; tr.told = 0; tr.eater = null; }
        else { tr.x = w.x + tr.ref.dx; tr.y = seg.y - 7 * k; tr.perch = seg; }
      }
      // tell the nearest bird that is free to come for it
      if (tr.state === 'landed' && (!tr.told || S.vnow - tr.told > 25000 || !actors.some((a) => a.id === tr.eater))) {
        let best = null;
        let bd = Infinity;
        for (const a of actors) {
          if (a.brain.caged && !cageReady()) continue;
          const dd = Math.hypot(a.brain.x - tr.x, a.brain.y - tr.y) + (a.id === tr.eater ? 400 : 0);
          if (dd < bd) { bd = dd; best = a; }
        }
        if (best) { tr.told = S.vnow; tr.eater = best.id; best.brain.emit('treat'); }
      }
    }
    treatC.style.transform = `translate(${(tr.x - 20 * k).toFixed(1)}px, ${(tr.y - 20 * k).toFixed(1)}px)`;
  }

  // ------------------------------------------------------------ music ear (works from the output level only)
  const ear = {
    fast: 0, slow: 0, refr: 0, onsets: [], active: 0, on: false, bpm: 0, t: 0,
    feed(peak, dt) {
      this.t += dt;
      this.fast = lerp(this.fast, peak, 1 - Math.exp(-dt * 30));
      this.slow = lerp(this.slow, peak, 1 - Math.exp(-dt * 2.2));
      this.refr -= dt;
      let onset = false;
      if (this.refr <= 0 && peak > 0.04 && this.fast > this.slow * 1.22 + 0.012) {
        onset = true;
        this.refr = 0.21;
        this.onsets.push(this.t);
      }
      while (this.onsets.length && this.t - this.onsets[0] > 6) this.onsets.shift();
      const loud = this.slow > 0.02;
      // music has a steady pulse; speech does not. Most gaps between onsets must fit one beat length.
      let rhythmic = false;
      if (this.onsets.length >= 7 && this.onsets.length <= 27) {
        const gaps = [];
        for (let i = 1; i < this.onsets.length; i++) gaps.push(this.onsets[i] - this.onsets[i - 1]);
        const sorted = gaps.slice().sort((a, b) => a - b);
        const beat = sorted[Math.floor(sorted.length / 2)];
        let fit = 0;
        for (const g of gaps) {
          const r = g / beat;
          const near = Math.min(Math.abs(r - 1), Math.abs(r - 2), Math.abs(r - 0.5), Math.abs(r - 1.5), Math.abs(r - 3));
          if (near < 0.14) fit++;
        }
        rhythmic = fit / gaps.length >= 0.7;
      }
      this.active = clamp(this.active + (loud && rhythmic ? dt : -dt * 2), 0, 7);
      if (this.active > 4) this.on = true;
      else if (this.active < 1) this.on = false;
      if (onset && this.onsets.length > 5) {
        const iv = [];
        for (let i = 1; i < this.onsets.length; i++) iv.push(this.onsets[i] - this.onsets[i - 1]);
        iv.sort((a, b) => a - b);
        let bpm = 60 / iv[Math.floor(iv.length / 2)];
        while (bpm > 170) bpm /= 2;
        while (bpm < 80) bpm *= 2;
        this.bpm = bpm;
      }
      return onset;
    },
  };

  // ------------------------------------------------------------ whistle listener (optional, microphone)
  const mic = {
    stream: null, an: null, buf: null, ctx: null, run: 0, cool: 0,
    async start() {
      if (this.stream) return;
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
        this.ctx = new AudioContext();
        const src = this.ctx.createMediaStreamSource(this.stream);
        this.an = this.ctx.createAnalyser();
        this.an.fftSize = 2048;
        this.an.smoothingTimeConstant = 0.3;
        src.connect(this.an);
        this.buf = new Float32Array(this.an.frequencyBinCount);
        api.log('mic: listening for whistles');
      } catch (e) {
        api.log('mic: could not start: ' + e.message);
        this.stop();
        api.micFailed && api.micFailed(String(e.message || e));
      }
    },
    stop() {
      if (this.stream) for (const t of this.stream.getTracks()) t.stop();
      if (this.ctx) this.ctx.close().catch(() => {});
      this.stream = null; this.an = null; this.ctx = null; this.run = 0;
    },
    // a whistle is a single strong, narrow peak between ~900 Hz and 4 kHz that lasts a moment
    detect(dt) {
      if (!this.an) return false;
      this.cool -= dt;
      this.an.getFloatFrequencyData(this.buf);
      const hz = this.ctx.sampleRate / this.an.fftSize;
      const lo = Math.floor(900 / hz);
      const hi = Math.ceil(4000 / hz);
      let peak = -Infinity;
      let pi = lo;
      let sum = 0;
      for (let i = lo; i <= hi; i++) { const v = this.buf[i]; sum += v; if (v > peak) { peak = v; pi = i; } }
      const mean = sum / (hi - lo + 1);
      // energy just outside the peak: a pure tone falls away fast
      const side = (this.buf[Math.max(lo, pi - 12)] + this.buf[Math.min(hi, pi + 12)]) / 2;
      const tonal = peak > -52 && peak - mean > 30 && peak - side > 22;
      this.run = tonal ? this.run + dt : Math.max(0, this.run - dt * 2);
      if (this.run > 0.28 && this.cool <= 0) { this.run = 0; this.cool = 4; return true; }
      return false;
    },
  };

  // ------------------------------------------------------------ mouse
  function overBird(a, x, y) {
    const b = a.brain;
    if (!b || (b.mode !== 'perch' && b.mode !== 'climb')) return false;
    const s = a.s;
    const lx = (x - b.x) / s;
    const ly = (y - b.y) / s;
    const bx = (lx + 2) / 30;
    const by = (ly + 42) / 42;
    if (bx * bx + by * by <= 1) return true;
    const hx = lx - b.anchors.head.x;
    const hy = ly - b.anchors.head.y;
    return hx * hx + hy * hy <= 25 * 25;
  }
  function overHead(a, x, y) {
    const b = a.brain;
    if (!b || b.mode !== 'perch') return false;
    const s = a.s;
    const hx = (x - b.x) / s - b.anchors.head.x;
    const hy = (y - b.y) / s - b.anchors.head.y;
    return hx * hx + hy * hy <= 27 * 27;
  }
  // behind a shut door he cannot be picked up
  const shutIn = (a) => a.brain.caged && !(cage.open && cage.door > 0.5);
  function birdAt(x, y, any) {
    let hit = null;
    for (const a of actors) {
      if (!overBird(a, x, y)) continue;
      if (onCage(a) && covered(x, y)) continue;            // a window is in front of him
      if (!any && shutIn(a)) continue;
      if (!hit || (hit.brain.caged && !a.brain.caged)) hit = a;   // a bird outside is in front
    }
    return hit;
  }
  function overCage(x, y) {
    const b = cage.box;
    return !!b && x >= b.x && x <= b.x + b.w && y >= b.y + b.h * 0.04 && y <= b.y + b.h + 6 && !covered(x, y);
  }
  function wantInteractive() {
    const m = S.mouse;
    if (m.grabbed || m.cage || (m.down && m.actor)) return true;
    if (S.treat && S.treat.state === 'hand') return true;
    const c = S.cursor;
    return !!birdAt(c.x, c.y, true) || overCage(c.x, c.y);
  }
  function syncInteractive() {
    const want = wantInteractive();
    if (want !== S.interactive) {
      S.interactive = want;
      api.setInteractive(want);
    }
    const c = S.cursor;
    const m = S.mouse;
    let cur = 'default';
    if (m.grabbed) cur = 'grabbing';
    else if (m.cage && m.cage.dragging) cur = 'ew-resize';
    else if (S.treat && S.treat.state === 'hand') cur = 'grabbing';
    else if (birdAt(c.x, c.y)) cur = 'grab';
    else if (overCage(c.x, c.y)) cur = 'pointer';
    if (document.body.style.cursor !== cur) document.body.style.cursor = cur;
  }
  function grab(a) {
    const m = S.mouse;
    m.grabbed = true;
    a.canvas.style.zIndex = '5';
    a.brain.emit('grab', { ox: 0, oy: 5 });
  }

  window.addEventListener('mousedown', (e) => {
    const m = S.mouse;
    const x = e.clientX;
    const y = e.clientY;
    m.x = x; m.y = y; m.button = e.button;
    if (S.treat && S.treat.state === 'hand') {
      if (e.button === 0) { S.treat.state = 'falling'; S.treat.vy = 0; }
      else { S.treat = null; treatC.style.display = 'none'; }
      return;
    }
    if (e.button !== 0) return;
    const a = birdAt(x, y);
    if (a) {
      m.down = true; m.actor = a; m.moved = 0; m.downAt = performance.now(); m.grabbed = false;
    } else if (overCage(x, y)) {
      m.cage = { dx: cage.cx - x, moved: 0, dragging: false };
    }
  });
  window.addEventListener('mousemove', (e) => {
    const m = S.mouse;
    const x = e.clientX;
    const y = e.clientY;
    const step = Math.hypot(x - m.x, y - m.y);
    if (m.down && m.actor && !m.grabbed) {
      m.moved += step;
      if (m.moved > 6) grab(m.actor);
    }
    if (m.cage) {
      m.cage.moved += step;
      if (m.cage.moved > 6) m.cage.dragging = true;
      if (m.cage.dragging) {
        S.state.settings.cageX = x + m.cage.dx + S.bounds.x;
        placeCage();
        rebuildPerches();
      }
    }
    m.x = x; m.y = y;
  });
  window.addEventListener('mouseup', (e) => {
    const m = S.mouse;
    if (e.button !== 0) return;
    if (m.cage) {
      if (m.cage.dragging) api.setSetting('cageX', Math.round(cage.cx + S.bounds.x));
      else setCage(!cage.open);          // a plain click opens or shuts the door
      m.cage = null;
    }
    if (m.down && m.actor && actors.includes(m.actor)) {
      if (m.grabbed) m.actor.brain.emit('release');
      else m.actor.brain.emit('poke');
    }
    m.down = false; m.actor = null; m.grabbed = false;
  });
  window.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const a = birdAt(e.clientX, e.clientY, true);
    if (a) api.menu(a.id);
    else if (overCage(e.clientX, e.clientY)) api.menu(null);
  });

  function stepPetting(dt) {
    const c = S.cursor;
    const m = S.mouse;
    for (const a of actors) {
      const p = a.pet;
      p.t -= dt;
      if (p.t <= 0) { p.t = 1.1; p.dist = 0; }
      if (!m.down && !m.cage && overHead(a, c.x, c.y)) {
        p.dist += Math.hypot(c.x - p.lx, c.y - p.ly);
        if (p.dist > 95) { p.dist = 40; p.t = 1.1; a.brain.emit('pet'); }
      } else {
        p.dist = Math.max(0, p.dist - dt * 120);
      }
      p.lx = c.x; p.ly = c.y;
    }
    // holding the button still on him for a moment also picks him up
    if (m.down && m.actor && !m.grabbed && performance.now() - m.downAt > 260) grab(m.actor);
  }

  // whistle or "Call him": the first free bird rides the pointer, the other lands close by
  function callBirds(id) {
    let rider = false;
    for (const a of actors) {
      if (id && a.id !== id) continue;
      const shut = a.brain.caged && !cage.open;
      a.brain.emit('call', { ride: !rider && !shut });
      if (!shut) rider = true;
    }
  }

  // ------------------------------------------------------------ the frame
  let saveT = 0;
  function saveNow() {
    const moods = {};
    for (const a of actors) moods[a.id] = a.brain.mood;
    api.save({ stats: S.shared.stats, moods });
  }
  function step(dt) {
    if (!S.ready || S.paused) return;
    S.vnow += dt * 1000;
    // after a pause (a fullscreen game, sleep) catch the clock up with the real one
    if (S.real && Date.now() - S.vnow > 1500) S.vnow = Date.now();
    // cursor
    if (S.rawCursor) {
      const nx = S.rawCursor.x - S.bounds.x;
      const ny = S.rawCursor.y - S.bounds.y;
      const sp = Math.hypot(nx - S.cursor.x, ny - S.cursor.y) / Math.max(dt, 0.001);
      S.cursor.speed = lerp(S.cursor.speed, sp, 0.4);
      S.cursor.still = sp > 2 ? 0 : S.cursor.still + dt;
      S.cursor.x = nx; S.cursor.y = ny;
      S.cursor.down = !!S.rawCursor.down;
    }
    const st = S.state.settings;
    S.music.onset = st.music ? ear.feed(S.peak, dt) : false;
    S.music.on = st.music && ear.on;
    S.music.bpm = ear.bpm;
    if (st.whistle && mic.an && mic.detect(dt)) callBirds();
    if (S.quietOn && S.vnow > S.quietUntil) { S.quietOn = false; K.Audio.configure({ quiet: false }); }
    for (let i = S.timers.length - 1; i >= 0; i--) {
      if (S.timers[i].at <= S.vnow) { const t = S.timers.splice(i, 1)[0]; t.fn(); }
    }
    stepTreat(dt);

    // the door stays open until everybody is back in
    const anyOut = actors.some((a) => !a.brain.caged);
    const target = cage.open || anyOut ? 1 : 0;
    if (cage.door !== target) {
      const before = cage.door;
      cage.door = target > cage.door ? Math.min(1, cage.door + dt * 2.4) : Math.max(0, cage.door - dt * 2.4);
      if (cage.door === 0 && before > 0) K.Audio.latch();
    }
    const ready = cageReady();
    const cageOnly = cage.perch ? [cage.perch] : S.perches;
    const base = {
      now: S.vnow, cursor: S.cursor, displays: S.displays,
      bounds: { x: 0, y: 0, w: S.bounds.w, h: S.bounds.h },
      winById: (id) => S.winMap.get(id) || null,
      keys: S.keys, userIdle: S.userIdle, hour: new Date(S.vnow).getHours(),
      music: S.music, real: S.real, cageOpen: cage.open, cageReady: ready, flock: actors.length, cageGeo: cage.geo,
    };
    S.keys = 0;
    const tr = S.treat && S.treat.state === 'landed' ? S.treat : null;
    for (const a of actors) {
      const b = a.brain;
      const others = [];
      let busy = S.mouse.grabbed;
      for (const o of actors) {
        if (o === a) continue;
        const ob = o.brain;
        others.push({
          id: o.id, s: o.s, key: ob.mode === 'perch' ? K.perchKey(ob.perch) : '', x: ob.x,
          goalKey: ob.goal ? ob.goal.key : null, goalX: ob.goal ? ob.goal.x : 0,
        });
        if (ob.mode === 'cursor' || ob.actName === 'steal' || ob.actName === 'comeHere') busy = true;
      }
      const env = Object.assign({}, base, {
        perches: b.caged && !ready ? cageOnly : S.perches,
        slotX: slotX(a), others, cursorBusy: busy,
        treat: tr && tr.eater === a.id ? tr : null,
      });
      b.update(dt, env);
    }
    stepPetting(dt);
    stepParticles(dt);
    // ask the main process to follow the windows they stand on, at full rate
    const ids = [];
    for (const a of actors) {
      const p = a.brain.perch;
      if (p && p.kind === 'window' && !ids.includes(p.winId)) ids.push(p.winId);
    }
    const key = ids.join(',');
    if (key !== S.trackKey) { S.trackKey = key; api.track(ids); }
    saveT += dt;
    if (S.dirty && saveT > 4) { saveT = 0; S.dirty = false; saveNow(); }
  }

  function render() {
    if (!S.ready) return;
    const d = dpr();
    drawCageFront();
    clipCage();
    for (const a of actors) {
      const b = a.brain;
      const s = a.s;
      // repaint only when the pose has visibly changed (a bird sitting still costs next to nothing)
      const o = b.out;
      let sig = a.canvas.width + ':';
      for (const k in o) { const v = o[k]; sig += (typeof v === 'number' ? Math.round(v * (k === 'breathe' ? 5 : 160)) : v) + ','; }
      if (sig !== a.sig) {
        a.sig = sig;
        const g = a.ctx;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, a.canvas.width, a.canvas.height);
        g.setTransform(d * s, 0, 0, d * s, BOX.ox * s * d, BOX.oy * s * d);
        b.anchors = K.drawBird(g, o, a.id);
      }
      const x = Math.round((b.x - BOX.ox * s) * d) / d;
      const y = Math.round((b.y - BOX.oy * s) * d) / d;
      const tf = `translate(${x}px, ${y}px)`;
      if (tf !== a.tf) { a.tf = tf; a.canvas.style.transform = tf; }
      clipTo(a.canvas, x, y, a.canvas.width / d, a.canvas.height / d, behind() && onCage(a));
      const inside = b.caged;
      if (inside !== a.inside) {
        a.inside = inside;
        a.canvas.classList.toggle('in', inside);
        a.canvas.style.zIndex = '';
      }
      placeBubble(a);
    }
    drawParticles();
    syncInteractive();
  }

  // The loop runs on a timer, not on requestAnimationFrame: on a fast monitor rAF
  // makes the whole graphics stack tick 144 times a second even when nothing
  // changes. They only need a high frame rate while actually moving.
  const FAST = new Set(['wander', 'dance', 'groove', 'greet', 'shake', 'scratch', 'peck', 'eat', 'petted', 'startled', 'held', 'sleep', 'nap', 'climb',
    'steal', 'comeHere', 'lap', 'fly', 'home', 'recover', 'announce', 'intro', 'stretch', 'poked', 'learn', 'scream', 'reply']);
  function frameRate() {
    const m = S.mouse;
    if (m.grabbed || m.cage || (S.treat && S.treat.state !== 'landed')) return 60;
    if (cage.door > 0 && cage.door < 1) return 60;
    let r = 10;
    for (const a of actors) {
      const b = a.brain;
      if (b.mode !== 'perch' || b.balance > 0.05) return 60;     // flying, carried, or riding a window that is being moved
      if (b.sleeping) continue;
      // busy on his feet (walking, preening a wing, dancing): smooth enough at 40; just sitting: 24
      r = Math.max(r, FAST.has(b.actName) ? 40 : b.typing > 0.03 ? 36 : 24);
    }
    return r;
  }
  let last = performance.now();
  function loop() {
    const now = performance.now();
    const dt = clamp((now - last) / 1000, 0.001, 0.1);
    last = now;
    if (S.ready && !S.paused) { step(dt); render(); }
    setTimeout(loop, Math.max(2, 1000 / frameRate() - (performance.now() - now)));
  }

  // ------------------------------------------------------------ wiring to the main process
  function applySettings(st) {
    S.state.settings = st;
    S.shared.settings = st;
    const s = SIZES[st.size] || SIZES.medium;
    if (s !== S.s) {
      S.s = s;
      for (const a of actors) sizeActor(a);
      sizeTreat();
      if (actors.length) buildCage();
    }
    K.Audio.configure({ sound: !!st.sound, volume: typeof st.volume === 'number' ? st.volume : 0.45 });
    placeCage();
    rebuildPerches();
    if (st.whistle && !mic.stream) mic.start();
    if (!st.whistle && mic.stream) mic.stop();
  }
  function setBirds(birds) {
    S.state.birds = birds;
    for (const a of actors) if (birds[a.id]) a.brain.bird = birds[a.id];
  }

  api.onInit((data) => {
    // the overlay may have moved (a screen was added, removed, or went fullscreen): keep them where they were on the desktop
    if (S.state && S.bounds) {
      const sx = S.bounds.x - data.bounds.x;
      const sy = S.bounds.y - data.bounds.y;
      for (const a of actors) {
        const b = a.brain;
        b.x += sx; b.y += sy;
        if (b.perch && b.perch.kind === 'floor') b.perch.dx += sx;
      }
      if (S.treat) { S.treat.x += sx; S.treat.y += sy; }
    }
    S.bounds = data.bounds;
    S.displays = data.displays.map((d) => ({
      x: d.x - S.bounds.x, y: d.y - S.bounds.y, w: d.w, h: d.h,
      wx: d.wx - S.bounds.x, wy: d.wy - S.bounds.y, ww: d.ww, wh: d.wh,
    }));
    S.real = data.real !== false;
    if (typeof data.idle === 'number') S.userIdle = data.idle;     // known from the first frame: the hello waits for someone to be there
    const fresh = !S.state;
    S.state = data.state;
    S.shared.stats = data.state.stats || (data.state.stats = {});
    S.calls = data.calls || S.calls;
    S.windows = []; S.winMap = new Map();
    applySettings(data.state.settings);
    if (fresh) syncFlock(data.intro || null);
    else { setBirds(data.state.birds); syncFlock(null); }
    S.ready = true;
  });
  api.onTick((t) => {
    S.rawCursor = { x: t.x, y: t.y, down: t.d };
    S.keys += t.k || 0;
    if (typeof t.p === 'number') S.peak = t.p;
    const ws = t.ws || (t.w ? [t.w] : []);
    S.tracked = ws.map((w) => ({ id: w.id, x: w.x - S.bounds.x, y: w.y - S.bounds.y, w: w.w, h: w.h }));
    let moved = false;
    for (const w of S.tracked) {
      const cur = S.winMap.get(w.id);
      if (cur && (cur.x !== w.x || cur.y !== w.y || cur.w !== w.w || cur.h !== w.h)) { Object.assign(cur, w); moved = true; }
    }
    if (moved) rebuildPerches();
  });
  api.onWindows((list) => {
    setWindows(list.map((w) => ({ id: w.id, x: w.x - S.bounds.x, y: w.y - S.bounds.y, w: w.w, h: w.h, perch: w.perch })));
  });
  api.onStatus((st) => {
    S.userIdle = st.idle;
    if (st.paused !== S.paused) { S.paused = st.paused; if (S.paused) { K.Audio.hush(); } }
  });

  const ONE = new Set(['steal', 'lap']);      // things only one of them does at a time
  function command(name, data) {
    if (!S.state) return;
    const pickBirds = () => {
      const id = data && typeof data === 'object' ? data.id : null;
      let list = id ? actors.filter((a) => a.id === id) : actors.slice();
      if (!id && ONE.has(name)) list = list.filter((a) => !(a.brain.caged && !cage.open)).slice(0, 1);
      return list;
    };
    switch (name) {
      case 'settings': applySettings(data); break;
      case 'birds': setBirds(data); break;
      case 'calls': S.calls = data || S.calls; break;
      case 'flock': S.state.flock = data.flock; if (data.birds) setBirds(data.birds); syncFlock(null); break;
      case 'treat': giveTreat(typeof data === 'string' ? data : data.kind); break;
      case 'cage': setCage(data === 'toggle' ? !cage.open : !!data); break;
      case 'quiet':
        // data.until is a wall-clock time; the birds live on the stage clock
        S.quietUntil = S.vnow + Math.max(0, data.until - Date.now());
        S.quietOn = data.until > Date.now();
        K.Audio.configure({ quiet: S.quietOn });
        for (const a of actors) a.brain.emit('quiet', { until: S.quietOn ? S.quietUntil : 0 });
        break;
      case 'announce': {
        S.quietOn = false;
        K.Audio.configure({ quiet: false });
        for (const a of actors) a.brain.quietUntil = 0;
        const who = actors.find((a) => !(a.brain.caged && !cage.open)) || actors[0];
        if (who) who.brain.emit('announce', data);
        break;
      }
      case 'call': callBirds(data && data.id); break;
      // the birds window: try a recording, or a word that was just added
      case 'hear': {
        const c = (S.calls[data.id] || [])[data.index];
        if (c) { K.Audio.hush(); K.Audio.call(c.file, c.dur, c.gain); }
        break;
      }
      case 'learn': {
        const a = actors.find((q) => q.id === data.id);
        const known = ((S.state.birds[data.id] || {}).words || []).find((q) => q.text === data.text);
        if (a) { if (known && known.sound) K.Audio.hush(); a.brain.emit('learn', known || { text: data.text }); }
        break;
      }
      case 'saveNow': saveNow(); break;
      default:
        for (const a of pickBirds()) a.brain.emit(name, data);
        break;
    }
  }
  api.onCommand(command);

  K.app = {
    S, actors, cage, step, render, ear, mic, giveTreat, setCage, command, callBirds,
    get brain() { return actors[0] ? actors[0].brain : null; },
  };
  sizeTreat();
  setTimeout(loop, 30);
  api.ready();
})();
