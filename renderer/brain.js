// ba8ba8an — the brain. Decides what the bird does and produces a pose every
// frame. No DOM here: everything it needs arrives in `env`, everything it
// wants from the outside goes through `host`, so it can be simulated in Node.
(function () {
  'use strict';
  const K = (globalThis.K = globalThis.K || {});
  const W = K.World;
  const PI = Math.PI;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const sign = (v) => (v < 0 ? -1 : 1);

  const RATE = { wingAngle: 70, blink: 30, flight: 16, wingOpen: 20, squash: 22, itemBite: 30, beakOpen: 34, dangle: 14, legSwing: 30, sideStretch: 10, wingPitch: 9 };
  const NUMERIC = Object.keys(K.poseDefaults()).filter((k) => typeof K.poseDefaults()[k] === 'number' && k !== 'facing');

  // a word as it appears above his head
  function tidy(text) {
    const clean = String(text).trim();
    return /[!?.…]$/.test(clean) ? clean : clean + '!';
  }

  // each species has its own leanings (multipliers on how often it picks things)
  const TEMPER = {
    grey: { chatter: 1.4, watch: 1.5, fly: 0.9, wander: 0.9, preen: 1, shake: 1, dance: 1, scream: 1 },
    quaker: { chatter: 1.7, watch: 1, fly: 1.1, wander: 1.2, preen: 1, shake: 2.2, dance: 1.2, scream: 1.2 },
    ringneck: { chatter: 1.2, watch: 0.8, fly: 1.3, wander: 0.9, preen: 1.3, shake: 0.8, dance: 0.9, scream: 1.1 },
    senegal: { chatter: 0.7, watch: 1.2, fly: 0.9, wander: 1.1, preen: 1.1, shake: 1, dance: 1, scream: 0.8 },
    conure: { chatter: 1.1, watch: 1.1, fly: 1.4, wander: 1.6, preen: 0.9, shake: 1.2, dance: 1.5, scream: 1 },
  };
  // one name for "the thing he stands on", whether it is a perch or a remembered spot on one
  const pkey = (p) => (!p ? '' : p.kind === 'window' ? 'w' + p.winId : p.kind === 'floor' ? String(p.id) : p.kind);
  const FOOT_HOME = [6, -4];           // near foot, far foot: units in front of the point he stands on
  // the top of the cage is arched: how high it is at x
  const roofY = (h, x) => (h.arch ? h.arch.top - h.arch.h * Math.sqrt(Math.max(0, 1 - ((x - h.arch.cx) / h.arch.hw) * ((x - h.arch.cx) / h.arch.hw))) : h.y);

  class Brain {
    constructor(opts) {
      this.state = opts.state;          // { settings, stats } shared by the flock
      this.host = opts.host;
      this.sp = opts.species || K.SPECIES.grey;
      this.id = opts.id || this.sp.id;
      this.bird = opts.bird || { name: 'Bird', words: [] };   // his own name and words
      this.temper = TEMPER[this.sp.kind || this.sp.id] || TEMPER.grey;
      this.s = opts.scale || 1.2;      // pixels per bird unit
      this.x = opts.x || 300;
      this.y = opts.y || 300;
      this.facing = 1;
      this.mode = 'air';               // 'perch' | 'air' | 'held' | 'cursor'
      this.perch = null;
      this.pose = K.poseDefaults();
      this.tp = K.poseDefaults();
      this.out = K.poseDefaults();
      this.anchors = { beak: { x: 27, y: -71 }, head: { x: 13, y: -80 } };
      this.act = null;
      this.actName = 'none';
      this.events = [];
      this.t = 0;
      this.dt = 0.016;
      this.env = null;
      this.mood = { energy: 0.85, joy: 0.6, hunger: 0.25 };
      this.nod = 0; this.nodV = 0;
      this.typing = 0;                 // 0..1 recent typing energy
      this.groove = 0;
      this.blinkT = rnd(1.5, 4); this.blinkA = 0;
      this.attn = 0.6;                 // how much he tracks the cursor
      this.lookFree = true;
      this.excite = 0;
      this.balance = 0;
      this.perchSpeed = 0;
      this.badPerch = 0;
      this.sleeping = false;
      this.busy = false;               // true while doing something that must not be interrupted by idle logic
      this.lastFlight = 0;
      this.lastSteal = 0;
      this.nextSteal = rnd(1000, 1700);  // first heist some 17-28 minutes in, then every 40-75 minutes
      this.lastUserIdle = 0;
      this.perchSince = 0;
      this.quietUntil = 0;
      this.petT = 0;
      this.hidden = false;
      this.introKind = opts.intro || (opts.firstRun ? 'full' : null);   // 'full' (very first launch) | 'cage' (just the hints)
      this.firstRun = !!this.introKind;
      this.turnSquash = 0;
      this.trace = [];
      // legs: where each foot stands (units from the point under him, screen direction) and its step in progress
      this.feet = [{ u: FOOT_HOME[0], lift: 0, sw: null }, { u: FOOT_HOME[1], lift: 0, sw: null }];
      this.walkDX = 0;                 // pixels walked since the last frame
      this.walkV = 0;
      this.stillT = 0;
      this.stepCool = 0;
      this.waddle = 0;
      this.wantOut = 0;                // when he means to leave the open cage
      this.goal = null;                // where he is flying to (so the other bird can keep clear)
      this.nextScream = 0;
      this.wakeAt = 0;                 // when the opening door wakes him
      this.stiff = false;              // he has slept in the cage and not stretched yet
    }

    // ------------------------------------------------------------ helpers
    get k() { return this.s / 1.2; }
    stat(name, n) { const st = this.state.stats; st[name] = (st[name] || 0) + (n === undefined ? 1 : n); this.host.saveSoon(); }
    set(o) { Object.assign(this.tp, o); }
    resetPose() {
      const keep = this.tp.facing;
      this.tp = K.poseDefaults();
      this.tp.facing = keep;
      if (this.mode === 'air') { this.tp.flight = 1; this.tp.wingOpen = 1; }
    }
    face(dir) {
      dir = dir < 0 ? -1 : 1;
      if (dir !== this.facing) { this.facing = dir; if (this.mode === 'perch') this.turnSquash = 1; }
    }
    emit(ev, data) { this.events.push({ ev, data }); }

    start(name, gen) {
      if (this.act) { try { this.act.return(); } catch (e) {} }
      this.resetPose();
      this.lookFree = true;
      this.attn = 0.6;
      this.busy = false;
      this.actName = name;
      this.act = gen;
      // a short diary of what he has been up to (kept in memory only; handy for debugging)
      this.trace.push([Math.round(this.t * 10) / 10, name, this.mode, Math.round(this.x), Math.round(this.y)]);
      if (this.trace.length > 60) this.trace.shift();
    }

    refFor(perch, x) {
      const env = this.env;
      if (perch.kind === 'window') {
        const w = env.winById(perch.winId);
        return { kind: 'window', winId: perch.winId, dx: x - (w ? w.x : perch.x1) };
      }
      if (perch.kind === 'cage') return { kind: 'cage', dx: x - perch.x1 };
      if (perch.kind === 'cagetop') return { kind: 'cagetop', dx: x - perch.x1 };
      return { kind: 'floor', id: perch.id, dx: x };
    }
    resolveRef(ref) {
      const env = this.env;
      if (!ref) return null;
      if (ref.kind === 'window') {
        const w = env.winById(ref.winId);
        return w ? { x: w.x + ref.dx, y: w.y } : null;
      }
      if (ref.kind === 'cage') {
        const h = env.perches.find((p) => p.kind === 'cage');
        return h ? { x: clamp(h.x1 + ref.dx, h.x1, h.x2), y: h.y } : null;
      }
      if (ref.kind === 'cagetop') {
        const h = env.perches.find((p) => p.kind === 'cagetop');
        if (!h) return null;
        const x = clamp(h.x1 + ref.dx, h.x1, h.x2);
        return { x, y: roofY(h, x) };
      }
      const f = env.perches.find((p) => p.id === ref.id);
      return f ? { x: clamp(ref.dx, f.x1, f.x2), y: f.y } : null;
    }
    segment() { return this.perch ? W.findPerchAt(this.env.perches, this.perch, this.x, 14) : null; }
    perchTarget(ref) {
      return () => {
        let pos = this.resolveRef(ref);
        if (pos && ref.kind === 'window' && !W.findPerchAt(this.env.perches, ref, pos.x, 30)) pos = null;
        if (!pos) {
          const alt = W.nearestPerch(this.env.perches, this.x, this.y);
          if (!alt) return null;
          ref = this.refFor(alt.perch, alt.x);
          pos = this.resolveRef(ref);
          if (!pos) return null;
        }
        return { x: pos.x, y: pos.y, perch: ref };
      };
    }
    onScreenY(y) { const b = this.env.bounds; return clamp(y, b.y + 96 * this.s, b.y + b.h); }
    get caged() { return this.mode === 'perch' && !!this.perch && this.perch.kind === 'cage'; }
    // elbow room between two birds: units scaled by the average of their sizes
    room(o, units) { return units * (this.s + (o.s || this.s)) / 2; }
    // shift a landing spot along its perch so he does not land on the other bird
    spot(perch, x) {
      const key = pkey(perch);
      let xx = clamp(x, perch.x1, perch.x2);
      for (let pass = 0; pass < 2; pass++) {
        for (const o of this.env.others || []) {
          const gap = this.room(o, 68);
          const ox = o.key === key ? o.x : o.goalKey === key ? o.goalX : null;
          if (ox === null || Math.abs(xx - ox) >= gap) continue;
          const okR = ox + gap <= perch.x2;
          const okL = ox - gap >= perch.x1;
          if (okR && (!okL || xx >= ox)) xx = ox + gap;
          else if (okL) xx = ox - gap;
        }
      }
      return xx;
    }
    displayAt(x, y) {
      const ds = this.env.displays;
      for (const d of ds) if (x >= d.x && x < d.x + d.w && y >= d.y - 5 && y <= d.y + d.h + 5) return d;
      return ds[0];
    }

    // ------------------------------------------------------------ primitive actions
    *wait(sec) { let t = 0; while (t < sec) { yield; t += this.dt; } }
    // move some pose targets smoothly over `sec` seconds (for slow, deliberate movements)
    *ease(sec, to) {
      const from = {};
      for (const k in to) from[k] = this.tp[k];
      let t = 0;
      while (t < sec) {
        yield;
        t += this.dt;
        const u = Math.min(1, t / sec);
        const e = u * u * (3 - 2 * u);
        for (const k in to) this.tp[k] = lerp(from[k], to[k], e);
      }
    }

    *flyTo(getTarget, opts) {
      opts = opts || {};
      const s = this.s;
      const fromAir = this.mode === 'air';
      this.busy = true;
      this.lookFree = false;
      let tgt = getTarget();
      if (!tgt) { this.busy = false; return false; }
      // straight from sleep in the cage: he wakes and stretches before he goes anywhere
      if (!fromAir && this.stiff && this.caged && !opts.rush) {
        yield* this.wakeUp();
        this.busy = true;
        this.lookFree = false;
        tgt = getTarget() || tgt;
      }
      this.stiff = false;
      this.goal = tgt.perch ? { key: pkey(tgt.perch), x: tgt.x } : null;
      if (Math.abs(tgt.x - this.x) > 10) this.face(tgt.x - this.x);
      if (!fromAir) {
        this.set({ squash: 1, bodyTilt: 0.32, wingOpen: 0.5, wingAngle: 0.8 });
        yield* this.wait(0.13);
      }
      this.perch = null;
      this.mode = 'air';
      this.lastFlight = this.t;
      this.host.sfx('flap');
      const sx = this.x;
      const sy = this.y;
      const dist0 = Math.hypot(tgt.x - sx, tgt.y - sy);
      const speed = (opts.speed || 540) * this.k;
      const T = clamp(dist0 / speed, opts.minT || 0.5, 3.2);
      const arc = clamp(dist0 * 0.22, 26, 150) * (opts.arc === undefined ? 1 : opts.arc) * this.k;
      const top = this.env.bounds.y + 100 * s;
      let t = 0;
      let phase = -PI / 2;
      let px = sx;
      let py = sy;
      let flaps = 0;
      let lastSin = 0;
      while (t < T) {
        yield;
        t += this.dt;
        tgt = getTarget() || tgt;
        const u = Math.min(1, t / T);
        const e = u * u * (3 - 2 * u);
        const cx = (sx + tgt.x) / 2;
        const cy = Math.max(top, Math.min(sy, tgt.y) - arc);
        const a = (1 - e) * (1 - e);
        const b = 2 * (1 - e) * e;
        const c = e * e;
        const nx = a * sx + b * cx + c * tgt.x;
        const ny = a * sy + b * cy + c * tgt.y;
        const vy = (ny - py) / Math.max(this.dt, 0.001);
        const vx = (nx - px) / Math.max(this.dt, 0.001);
        px = nx; py = ny;
        if (Math.abs(vx) > 40) this.face(vx);
        const braking = !opts.hover && u > 0.8;
        phase += this.dt * (braking ? 12 : 8.4) * 2 * PI;
        const sn = Math.sin(phase);
        if (lastSin > 0 && sn <= 0) { flaps++; if (flaps <= 2 || braking) this.host.sfx('flap'); }
        lastSin = sn;
        this.x = nx;
        this.y = ny + sn * 1.6 * s;
        const bk = braking ? (u - 0.8) / 0.2 : 0;
        this.tp.flight = braking ? lerp(1, 0.3, bk) : 1;
        this.tp.wingOpen = 1;
        this.tp.wingAngle = braking ? 0.4 + 0.55 * sn : sn * 0.95;
        this.tp.bodyTilt = clamp(vy / (900 * this.k), -0.4, 0.45) * (1 - bk) - 0.28 * bk;
        this.tp.tailFan = braking ? 1 : 0.45;
        this.tp.squash = 0;
      }
      this.x = tgt.x;
      this.y = tgt.y;
      this.goal = null;
      if (opts.hover) { this.busy = false; return true; }
      if (tgt.perch) {
        this.perch = tgt.perch;
        this.mode = 'perch';
        this.perchSince = this.t;
        this.badPerch = 0;
      }
      this.set({ flight: 0, wingOpen: 0, squash: 0.8, bodyTilt: 0.12, tailFan: 0.2, wingAngle: 0.6 });
      yield* this.wait(0.13);
      this.set({ squash: 0, bodyTilt: 0, tailFan: 0 });
      yield* this.wait(0.12);
      this.busy = false;
      this.lookFree = true;
      this.mood.energy = clamp(this.mood.energy - 0.01, 0, 1);
      this.stat('flights');
      return true;
    }

    // keep hovering in place (used while waiting in the air)
    *hover(sec, getPos) {
      let t = 0;
      let phase = 0;
      while (t < sec) {
        yield;
        t += this.dt;
        phase += this.dt * 9 * 2 * PI;
        if (getPos) { const p = getPos(); this.x += (p.x - this.x) * Math.min(1, this.dt * 12); this.y += (p.y - this.y) * Math.min(1, this.dt * 12); }
        this.tp.flight = 0.75;
        this.tp.wingOpen = 1;
        this.tp.wingAngle = Math.sin(phase) * 0.9;
        this.tp.tailFan = 0.8;
      }
    }

    *walkTo(xTarget, free) {
      const seg = this.segment();
      if (!seg || this.mode !== 'perch') return;
      // stay on this perch and clear of the other bird
      let lo = seg.x1 + 6;
      let hi = seg.x2 - 6;
      const key = pkey(this.perch);
      for (const o of this.env.others || []) {
        if (o.key !== key || free) continue;
        const gap = this.room(o, 64);
        if (o.x >= this.x) hi = Math.min(hi, o.x - gap); else lo = Math.max(lo, o.x + gap);
      }
      if (hi < lo) return;
      xTarget = clamp(xTarget, lo, hi);
      if (Math.abs(xTarget - this.x) < 4) return;
      const dir = sign(xTarget - this.x);
      if (dir !== this.facing) { this.face(dir); yield* this.wait(0.32); }   // shuffle round first
      const top = 24 * this.s;         // pixels a second: an unhurried waddle
      let v = 0;
      let guard = 0;
      while (this.perch && this.mode === 'perch' && guard < 40) {
        yield;
        guard += this.dt;
        const left = Math.abs(xTarget - this.x);
        if (left < 0.8) break;
        // ease away from a stop and into the next one; the feet (see stepFeet) follow the body
        const want = Math.min(top, Math.max(top * 0.25, left * 4.5));
        v += (want - v) * Math.min(1, this.dt * 7);
        const step = Math.min(v * this.dt, left);
        this.perch.dx += dir * step;
        this.x += dir * step;
        this.walkDX += dir * step;
        this.tp.bodyTilt = 0.05;
      }
      this.set({ bodyTilt: 0 });
      yield* this.wait(0.28);
    }

    *talk(sec) {
      let t = 0;
      this.tp.neck = 0.45;
      while (t < sec) {
        yield;
        t += this.dt;
        this.tp.beakOpen = 0.25 + 0.6 * Math.abs(Math.sin(t * 17));
        this.tp.headRot = -0.08 + Math.sin(t * 5) * 0.06;
      }
      this.tp.beakOpen = 0;
      this.tp.neck = 0;
    }

    // "say" one of his words: the text appears above his head (nobody actually talks)
    *speak(word, forcedText) {
      let text = forcedText;
      if (!text && word) { text = tidy(word.text); this.stat('wordsSaid'); }
      if (!text) return;
      if (this.host.talking && this.host.talking()) {     // the other bird is mid-sentence
        this.host.sfx('chirp');
        this.set({ beakOpen: 0.6 });
        yield* this.wait(0.2);
        this.set({ beakOpen: 0 });
        return;
      }
      const sound = !forcedText && word && word.sound;
      const dur = this.host.say(text, sound ? { sound } : undefined);
      yield* this.talk(clamp(dur, 0.5, sound ? 8 : 2.6));
    }
    chooseWord() {
      const ws = this.bird.words || [];
      if (!ws.length) return null;
      let w = pick(ws);
      if (ws.length > 1 && w === this.lastWord) w = pick(ws);
      this.lastWord = w;
      return w;
    }

    // ------------------------------------------------------------ idle behaviours
    *lookAround() {
      const n = Math.floor(rnd(1, 4));
      for (let i = 0; i < n; i++) {
        if (Math.random() < 0.22) this.face(-this.facing);
        this.set({ headRot: rnd(-0.35, 0.3), neck: Math.random() < 0.3 ? rnd(0.3, 0.9) : 0, headDX: rnd(-1.5, 2) });
        this.attn = Math.random() < 0.5 ? 0.9 : 0.15;
        yield* this.wait(rnd(0.6, 2.2));
      }
      this.set({ headRot: 0, neck: 0, headDX: 0 });
    }
    *vibe() { this.attn = 0.35; yield* this.wait(rnd(1.5, 4)); }
    *watchCursor() {
      this.attn = 1;
      const c = this.env.cursor;
      if (Math.abs(c.x - this.x) > 30) this.face(c.x - this.x);
      this.set({ neck: 0.5, headRot: -0.05 });
      let t = 0;
      const dur = rnd(2, 5);
      while (t < dur) {
        yield;
        t += this.dt;
        const cc = this.env.cursor;
        if (Math.abs(cc.x - this.x) > 60 * this.s && sign(cc.x - this.x) !== this.facing && Math.random() < this.dt * 1.5) this.face(cc.x - this.x);
      }
      this.set({ neck: 0 });
    }
    *preen() {
      this.lookFree = false;
      this.set({ headRot: 0.95, headDX: -2, headDY: 13, fluff: 0.35, bodyTilt: -0.04 });
      yield* this.wait(0.3);
      let t = 0;
      const dur = rnd(1.6, 3.4);
      while (t < dur) {
        yield;
        t += this.dt;
        this.tp.headDY = 13 + Math.sin(t * 13) * 2.4;
        this.tp.headDX = -2 + Math.sin(t * 6.5) * 2.5;
        this.tp.beakOpen = 0.2 + 0.2 * Math.abs(Math.sin(t * 13));
        this.tp.blink = 0.6;
      }
      this.set({ headRot: 0, headDX: 0, headDY: 0, fluff: 0, bodyTilt: 0, beakOpen: 0, blink: 0 });
      yield* this.wait(0.25);
    }
    *scratch() {
      this.lookFree = false;
      this.set({ reach: 1, reachTo: 'head', headRot: 0.5, headDY: 6, blink: 0.75, bodyTilt: -0.05 });
      yield* this.wait(0.3);
      let t = 0;
      const dur = rnd(1.2, 2.2);
      while (t < dur) {
        yield;
        t += this.dt;
        this.tp.reach = 0.9 + 0.1 * Math.sin(t * 34);
        this.tp.headRot = 0.5 + 0.07 * Math.sin(t * 34);
      }
      this.set({ reach: 0, headRot: 0, headDY: 0, blink: 0, bodyTilt: 0 });
      yield* this.wait(0.3);
    }
    // The stretches parrots do. One side: the wing opens like a fan down and
    // back, the leg of that side goes out behind under it and the tail spreads.
    // Then both wings lifted over the back while he leans forward and reaches
    // with his neck.
    *stretchSide(far) {
      this.lookFree = false;
      // the fan reaches a long way behind him: with the other bird close behind
      // on the same perch he turns to face it first, so it opens the other way
      const key = pkey(this.perch);
      const behind = (this.env.others || []).find((o) => o.key === key && (o.x - this.x) * this.facing < 0 && Math.abs(o.x - this.x) < this.room(o, 100));
      if (behind) {
        this.face(behind.x - this.x);
        yield* this.wait(0.3);
      }
      if (far === undefined) far = Math.random() < 0.3;
      const sg = far ? -1 : 1;
      this.set({ sway: 0.5 * sg, bodyTilt: 0.05 });               // weight onto the standing leg first
      yield* this.wait(0.22);
      yield* this.ease(0.75, { sideStretch: sg, tailFan: 1.25, tailAngle: 0.1, bodyTilt: 0.17, neck: 0.55, headRot: -0.1, blink: 0.8 });
      let t = 0;
      const hold = rnd(1.15, 1.6);
      while (t < hold) {
        yield;
        t += this.dt;
        if (t > 0.3) {
          // a little quiver at full reach
          this.tp.tailAngle = 0.1 + Math.sin(t * 34) * 0.014;
          this.tp.bodyTilt = 0.17 + Math.sin(t * 34) * 0.005;
        }
      }
      yield* this.ease(0.55, { sideStretch: 0, tailFan: 0, tailAngle: 0, bodyTilt: 0, neck: 0, headRot: 0, blink: 0, sway: 0 });
      yield* this.wait(0.2);
    }
    *stretchUp() {
      this.lookFree = false;
      // with the other bird right in front of him he stretches up instead of forward
      const key = pkey(this.perch);
      const tight = (this.env.others || []).some((o) => o.key === key && (o.x - this.x) * this.facing > 0 && Math.abs(o.x - this.x) < this.room(o, 125));
      const pitch = tight ? 1.02 : 0.86;
      this.set({ wingAngle: 1 });
      yield* this.ease(0.5, tight
        ? { wingOpen: 0.7, wingPitch: pitch, bodyTilt: 0.1, neck: 0.9, headRot: -0.2, squash: -0.3, tailFan: 0.4, blink: 0.85 }
        : { wingOpen: 0.7, wingPitch: pitch, bodyTilt: 0.38, neck: 0.95, headRot: -0.28, squash: 0.25, tailFan: 0.4, blink: 0.85 });
      let t = 0;
      const hold = rnd(0.8, 1.15);
      while (t < hold) {
        yield;
        t += this.dt;
        this.tp.wingPitch = pitch + Math.sin(t * 30) * 0.018;
      }
      yield* this.ease(0.4, { wingOpen: 0, wingPitch: 0, bodyTilt: 0, neck: 0, headRot: 0, squash: 0, tailFan: 0, blink: 0 });
      yield* this.wait(0.2);
    }
    *stretch() {
      const r = Math.random();
      if (r < 0.65) yield* this.stretchSide();
      else yield* this.stretchUp();
    }
    // Shut in the cage he sleeps. The door opening wakes him: a sleepy blink,
    // maybe a yawn, a good stretch, and then he is ready to come out.
    *cageSleep() {
      this.lookFree = false;
      if (this.t > 6 && this.t - this.perchSince < 8) {
        // only just home: settle down first
        this.set({ fluff: 0.45 });
        yield* this.wait(rnd(0.5, 1.4));
        if (Math.random() < 0.5) yield* this.shake(); else yield* this.yawn();
        this.lookFree = false;
        this.set({ blink: 0.5, fluff: 0.5, headDY: 3 });
        yield* this.wait(rnd(0.5, 1.1));
      }
      this.sleeping = true;
      this.stiff = true;
      try {
        this.set({ fluff: 0.85, squash: 0.5, blink: 1, headDY: 7, headDX: -4, headRot: 0.2, farFoot: 0.85 });   // asleep on one leg
        let z = rnd(0.8, 3);
        for (;;) {
          yield;
          z -= this.dt;
          if (z <= 0) { z = 3.2; this.host.particle('z'); }
          this.mood.energy = clamp(this.mood.energy + this.dt / 150, 0, 1);
          const env = this.env;
          if (!this.caged) break;
          if (this.firstRun && env.userIdle < 30) return;          // someone is here at last: the hello comes first
          if (env.cageOpen && this.quietUntil <= env.now && this.t >= this.wakeAt) break;
        }
      } finally {
        this.sleeping = false;
      }
      if (!this.caged) return;
      yield* this.wakeUp();
      if (this.env.cageOpen) this.wantOut = this.t - 0.01;      // off he goes
    }
    *wakeUp() {
      this.stiff = false;
      this.lookFree = false;
      // one sleepy look, a slow blink, then properly awake
      this.set({ blink: 0.55, headDY: 4, headDX: -2, fluff: 0.6, squash: 0.3, headRot: 0.1, farFoot: 0 });
      yield* this.wait(rnd(0.4, 0.7));
      this.set({ blink: 1 });
      yield* this.wait(0.14);
      this.set({ blink: 0.2, headDY: 1, headDX: 0, fluff: 0.35, squash: 0.1, headRot: 0 });
      yield* this.wait(rnd(0.25, 0.5));
      this.set({ blink: 0, fluff: 0.15, headDY: 0, squash: 0 });
      if (Math.random() < 0.4) { yield* this.yawn(); this.lookFree = false; }
      // one wing and leg, then the other side, the way a parrot does after a sleep
      const first = Math.random() < 0.5;
      yield* this.stretchSide(first);
      yield* this.wait(rnd(0.25, 0.45));
      yield* this.stretchSide(!first);
      yield* this.stretchUp();
      if (Math.random() < 0.35) yield* this.shake();
      this.resetPose();
    }
    *shake() {
      this.lookFree = false;
      this.set({ fluff: 1, blink: 1 });
      yield* this.wait(0.2);
      let t = 0;
      while (t < 0.55) {
        yield;
        t += this.dt;
        this.tp.sway = Math.sin(t * 60) * 0.5;
        this.tp.headRot = Math.sin(t * 60 + 1) * 0.16;
      }
      this.set({ fluff: 0, blink: 0, sway: 0, headRot: 0 });
      yield* this.wait(0.3);
    }
    *yawn() {
      this.lookFree = false;
      this.set({ beakOpen: 1, neck: 0.8, blink: 1, headRot: -0.25 });
      yield* this.wait(1.0);
      this.set({ beakOpen: 0, neck: 0, blink: 0, headRot: 0 });
      yield* this.wait(0.3);
    }
    *peck() {
      // tap the edge he is standing on
      this.lookFree = false;
      for (let i = 0; i < Math.floor(rnd(2, 5)); i++) {
        this.set({ bodyTilt: 0.86, headRot: 0.95, headDY: 14, squash: 0.6 });
        yield* this.wait(0.16);
        this.host.sfx('click');
        this.set({ bodyTilt: 0.6, headRot: 0.55, headDY: 7, squash: 0.4 });
        yield* this.wait(0.12);
      }
      this.set({ bodyTilt: 0, headRot: 0, headDY: 0, squash: 0 });
      yield* this.wait(0.2);
    }
    *chatter() {
      const s = this.state.settings;
      const r = Math.random();
      if (r < 0.55 && s.words !== false) {
        const w = this.chooseWord();
        if (w) { yield* this.speak(w); return; }
      }
      if (r < 0.8 && s.sound) { yield* this.sing(true); return; }
      this.host.sfx('chirp');
      this.set({ beakOpen: 0.6, neck: 0.4 });
      yield* this.wait(0.18);
      this.set({ beakOpen: 0, neck: 0 });
      yield* this.wait(0.2);
    }
    *wander() {
      const seg = this.segment();
      if (!seg) return;
      const span = seg.x2 - seg.x1;
      const tx = clamp(this.x + rnd(-1, 1) * Math.min(span, 260 * this.k), seg.x1 + 8, seg.x2 - 8);
      yield* this.walkTo(tx);
    }
    // the other bird is standing on top of him: shuffle along, or hop to the free side
    crowded() {
      if (this.mode !== 'perch' || !this.perch) return null;
      const key = pkey(this.perch);
      for (const o of this.env.others || []) if (o.key === key && Math.abs(o.x - this.x) < this.room(o, 48)) return o;
      return null;
    }
    *makeRoom(o) {
      const seg = this.segment();
      if (!seg) return;
      const gap = this.room(o, 70);
      const lo = seg.x1 + 6;
      const hi = seg.x2 - 6;
      // each goes its own way (when they stand on the very same spot, the names decide)
      const dir = Math.abs(this.x - o.x) < 1 ? (String(this.id) < String(o.id) ? -1 : 1) : this.x > o.x ? 1 : -1;
      const mine = o.x + dir * gap;
      yield* this.wait(0.15);
      if (mine >= lo && mine <= hi) { yield* this.walkTo(mine, true); return; }
      const far = o.x - dir * gap;
      if (far >= lo && far <= hi) {
        yield* this.flyTo(this.perchTarget(this.refFor(seg, far)), { arc: 0.5, minT: 0.45 });
        return;
      }
      if (this.caged && !this.env.cageReady) { yield* this.wait(1.5); return; }
      yield* this.flySomewhere('out');
    }
    *flySomewhere(prefer) {
      const env = this.env;
      const here = pkey(this.perch);
      const pool = env.perches.filter((p) => pkey(p) !== here && !(prefer === 'out' && p.kind === 'cage'));
      if (!pool.length) return;
      // prefer window tops, then the cage, then the floor; and he likes company
      const weighted = [];
      for (const p of pool) {
        let n = p.kind === 'window' ? 5 : p.kind === 'cage' || p.kind === 'cagetop' ? 2 : 1;
        if (prefer && p.kind === prefer) n += 20;
        if (p.kind !== 'cage' && (env.others || []).some((o) => o.key === pkey(p)) && p.x2 - p.x1 > 150 * this.s) n += 3;
        for (let i = 0; i < n; i++) weighted.push(p);
      }
      const p = pick(weighted);
      if (p.kind === 'cage') { yield* this.goHome(); return; }
      const x = this.spot(p, rnd(p.x1 + 10, p.x2 - 10));
      yield* this.flyTo(this.perchTarget(this.refFor(p, x)));
    }
    // Out of the open cage the way parrots do it: along the perch to the bars,
    // then up them beak first — bite, pull, step — and over the edge onto the
    // top of the cage.
    *climbOut() {
      const roof0 = this.env.perches.find((p) => p.kind === 'cagetop');
      if (!this.env.cageGeo || !roof0 || !this.caged || !this.env.cageOpen) { yield* this.flySomewhere('out'); return; }
      this.busy = true;
      if (this.stiff) { yield* this.wakeUp(); this.busy = true; }      // not without his stretch
      const s = this.s;
      const side = this.x < this.env.cageGeo.cx ? -1 : 1;       // the post on his side
      const seg = this.segment();
      if (seg) yield* this.walkTo(side < 0 ? seg.x1 + 1 : seg.x2 - 1, true);
      if (!this.caged || !this.env.cageGeo || !this.env.cageOpen) { this.busy = false; return; }
      this.busy = true;
      this.lookFree = false;
      this.face(side);
      yield* this.wait(0.3);
      // he takes hold with his beak first
      this.set({ neck: 1, headRot: -0.7, beakOpen: 0.45, bodyTilt: -0.2 });
      yield* this.wait(0.22);
      this.set({ beakOpen: 0 });
      this.host.sfx('click');
      yield* this.wait(0.08);
      if (!this.caged || !this.env.cageGeo) { this.busy = false; return; }
      const BAR = 14;                                // the bar his feet hold is this many units in front of him
      const HI = 23;                                 // heights of the upper and the lower foot above the point under him
      const LO = 10;
      let g = this.env.cageGeo;
      let rx = this.x - (g.cx + side * g.hw);        // where he is, measured from the top of the post
      let ry = this.y - g.top;
      this.mode = 'climb';
      this.perch = null;
      this.stiff = false;
      const place = () => {
        g = this.env.cageGeo || g;
        this.x = g.cx + side * g.hw + rx;
        this.y = g.top + ry;
      };
      const feet = (nf, ff, nx, fx) => {
        for (const o of [this.tp, this.pose]) {
          o.nfX = BAR - FOOT_HOME[0] - (nx || 0); o.ffX = BAR - FOOT_HOME[1] - (fx || 0);
          o.nfY = nf; o.ffY = ff; o.grip = 1;
        }
      };
      // onto the bars: the feet come up one after the other
      this.set({ bodyTilt: -0.38, nfX: BAR - FOOT_HOME[0], nfY: HI, grip: 1, tailAngle: -0.08 });
      {
        const x0 = rx;
        const x1 = -side * BAR * s;
        let t = 0;
        while (t < 0.34) {
          yield;
          t += this.dt;
          const u = Math.min(1, t / 0.34);
          rx = lerp(x0, x1, u * u * (3 - 2 * u));
          if (t > 0.16) { this.tp.ffX = BAR - FOOT_HOME[1]; this.tp.ffY = LO; }
          place();
        }
      }
      const endY = 13 * s;                           // his feet reach the top rail
      let nearHigh = true;
      let bites = 0;
      while (ry > endY + 0.5 && this.mode === 'climb') {
        // reach up and bite
        this.set({ neck: 1, headRot: -0.8, beakOpen: 0.45, headDY: -1, bodyTilt: -0.38 });
        let t = 0;
        while (t < 0.11) { yield; t += this.dt; place(); feet(nearHigh ? HI : LO, nearHigh ? LO : HI); }
        this.set({ beakOpen: 0 });
        if (bites++ % 2 === 0) this.host.sfx('click');
        t = 0;
        while (t < 0.05) { yield; t += this.dt; place(); }
        // pull himself up; the lower foot lets go and takes hold above the other one
        const step = Math.min((HI - LO) * s, ry - endY);
        const from = ry;
        this.set({ neck: 0.1, headRot: -0.42, headDY: 4.5, bodyTilt: -0.3 });
        t = 0;
        while (t < 0.21) {
          yield;
          t += this.dt;
          const u = Math.min(1, t / 0.21);
          const e = u * u * (3 - 2 * u);
          ry = from - step * e;
          const hold = HI - (step / s) * e;                    // the foot that holds sinks as he rises
          const swing = lerp(LO, HI, e);
          const off = Math.sin(u * PI) * 3.5;                  // and the other one comes off the bar on its way up
          if (nearHigh) feet(hold, swing, 0, off); else feet(swing, hold, off, 0);
          place();
        }
        nearHigh = !nearHigh;
      }
      // over the edge and onto the top, with a flutter for balance
      const roof = this.env.perches.find((p) => p.kind === 'cagetop');
      if (!roof || this.mode !== 'climb') { this.busy = false; return; }
      const ref = this.refFor(roof, this.spot(roof, g.cx + side * 0.46 * g.hw));
      this.goal = { key: 'cagetop', x: roof.x1 + ref.dx };
      this.set({ neck: 1, headRot: -0.3, beakOpen: 0.4 });
      { let t = 0; while (t < 0.12) { yield; t += this.dt; place(); } }
      this.set({ beakOpen: 0, grip: 0, nfX: 0, nfY: 0, ffX: 0, ffY: 0, neck: 0.3, headRot: 0.15, headDY: 0, bodyTilt: 0.15, tailAngle: 0, tailFan: 1, wingOpen: 1 });
      this.pose.grip = 0;
      this.host.sfx('flap');
      {
        const x0 = this.x;
        const y0 = this.y;
        let t = 0;
        const T = 0.62;
        while (t < T) {
          yield;
          t += this.dt;
          const u = Math.min(1, t / T);
          const e = u * u * (3 - 2 * u);
          const to = this.resolveRef(ref) || { x: x0, y: y0 - 30 * s };
          g = this.env.cageGeo || g;
          const cx = g.cx + side * (g.hw + 4 * s);
          const cy = Math.min(y0, to.y) - 26 * s;
          this.x = (1 - e) * (1 - e) * x0 + 2 * (1 - e) * e * cx + e * e * to.x;
          this.y = (1 - e) * (1 - e) * y0 + 2 * (1 - e) * e * cy + e * e * to.y;
          if (u > 0.3 && this.facing === side) this.face(-side);
          this.tp.wingAngle = 0.45 + 0.5 * Math.sin(t * 2 * PI * 9.5);
          this.tp.flight = 0.3 * Math.sin(u * PI);
        }
      }
      const at = this.resolveRef(ref);
      this.goal = null;
      if (!at) { this.mode = 'air'; this.busy = false; return; }
      this.x = at.x;
      this.y = at.y;
      this.perch = ref;
      this.mode = 'perch';
      this.perchSince = this.t;
      this.badPerch = 0;
      this.set({ flight: 0, wingOpen: 0, squash: 0.7, bodyTilt: 0.1, tailFan: 0.2, wingAngle: 0.6 });
      yield* this.wait(0.14);
      this.set({ squash: 0, bodyTilt: 0, tailFan: 0 });
      yield* this.wait(0.16);
      this.busy = false;
      this.lookFree = true;
      this.wantOut = this.t + rnd(2.5, 6);           // a look round from up there, then off he goes
    }
    // back to his own place on the perch in the cage
    *goHome() {
      const h = this.env.perches.find((p) => p.kind === 'cage');
      if (!h) { yield* this.flySomewhere('floor'); return; }
      const x = clamp(typeof this.env.slotX === 'number' ? this.env.slotX : (h.x1 + h.x2) / 2, h.x1, h.x2);
      if (this.caged) { if (Math.abs(x - this.x) > 8) yield* this.walkTo(x); return; }
      yield* this.flyTo(this.perchTarget({ kind: 'cage', dx: x - h.x1 }), { arc: 0.6 });
    }
    *sing(short) {
      this.lookFree = false;
      const tune = pick(K.Audio.TUNES);
      const notes = short ? tune.slice(0, 4) : tune;
      const res = this.host.whistle(notes) || { starts: [], duration: 1.2 };
      this.set({ neck: 1, headRot: -0.38, fluff: 0.25 });
      let t = 0;
      let ni = 0;
      while (t < res.duration + 0.15) {
        yield;
        t += this.dt;
        while (ni < res.starts.length && t >= res.starts[ni]) {
          ni++;
          this.host.particle('note');
          this.tp.beakOpen = 0.85;
        }
        this.tp.beakOpen = Math.max(0.15, this.tp.beakOpen - this.dt * 3.5);
        this.tp.sway = Math.sin(t * 4) * 0.35;
      }
      this.set({ neck: 0, headRot: 0, fluff: 0, beakOpen: 0, sway: 0 });
      this.mood.joy = clamp(this.mood.joy + 0.03, 0, 1);
      yield* this.wait(0.2);
    }
    *dance(sec, toMusic) {
      this.lookFree = false;
      this.busy = !toMusic;
      let t = 0;
      let phase = 0;
      let beat = 0;
      const dur = sec || 8;
      this.excite = 1;
      while (t < dur) {
        yield;
        t += this.dt;
        if (toMusic && !(this.env.music && this.env.music.on)) break;
        const hz = toMusic && this.env.music.bpm ? clamp(this.env.music.bpm / 60, 1.2, 3) : 2;
        phase += this.dt * hz * PI;
        const sn = Math.sin(phase);
        const b = Math.floor(phase / PI);
        if (b !== beat) {
          beat = b;
          if (b % 8 === 7) this.face(-this.facing);
          if (b % 4 === 3) this.host.particle('note');
        }
        this.tp.sway = sn;
        this.tp.bodyTilt = 0.12 * sn;
        this.tp.headRot = 0.25 * Math.sin(phase * 2);
        this.tp.headDY = 4 + 4 * Math.sin(phase * 2);
        this.tp.headDX = 2 * sn;
        this.tp.nearFoot = Math.max(0, sn) * 0.7;
        this.tp.farFoot = Math.max(0, -sn) * 0.7;
        this.tp.crest = 1;
        this.tp.squash = 0.25 + 0.25 * Math.sin(phase * 2);
        this.tp.wingOpen = b % 4 === 3 ? 0.55 : 0;
        this.tp.wingAngle = 0.7;
        this.tp.tailFan = 0.5 + 0.5 * Math.max(0, Math.sin(phase * 2));
      }
      this.resetPose();
      this.excite = 0;
      this.mood.joy = clamp(this.mood.joy + 0.08, 0, 1);
      this.busy = false;
      yield* this.wait(0.3);
    }
    *lap() {
      // a loop around the screen he is on, then back
      const d = this.displayAt(this.x, this.y - 10);
      const back = this.perch ? Object.assign({}, this.perch) : null;
      const m = 150 * this.k;
      const pts = [
        { x: d.wx + m, y: d.wy + m + 40 }, { x: d.wx + d.ww / 2, y: d.wy + m }, { x: d.wx + d.ww - m, y: d.wy + m + 40 },
        { x: d.wx + d.ww - m * 1.2, y: d.wy + d.wh * 0.6 }, { x: d.wx + d.ww / 2, y: d.wy + d.wh * 0.45 },
      ];
      if (Math.random() < 0.5) pts.reverse();
      for (const p of pts) yield* this.flyTo(() => p, { hover: true, speed: 780, arc: 0.35, minT: 0.3 });
      const tgt = back ? this.perchTarget(back) : this.perchTarget(this.refFor(this.env.perches[0], this.x));
      yield* this.flyTo(tgt);
      this.host.sfx('chirp');
      this.mood.joy = clamp(this.mood.joy + 0.05, 0, 1);
    }
    *nap(deep) {
      this.sleeping = true;
      this.lookFree = false;
      if (this.caged) this.stiff = true;
      try {
        this.set({ fluff: 0.85, squash: 0.5, blink: 1, headDY: 7, headDX: -4, headRot: 0.2, farFoot: 0.85 });   // asleep on one leg
        let t = 0;
        let z = 1.5;
        const dur = deep ? Infinity : rnd(25, 70);
        while (t < dur) {
          yield;
          t += this.dt;
          z -= this.dt;
          if (z <= 0) { z = 3.2; this.host.particle('z'); }
          this.mood.energy = clamp(this.mood.energy + this.dt / 150, 0, 1);
          const env = this.env;
          if (this.quietUntil > env.now) continue;
          if (this.caged && env.cageOpen && this.wakeAt && this.t >= this.wakeAt) break;   // the door opened
          if ((deep || this.firstRun) && env.userIdle < 2 && t > 1.5) break;        // you came back
          if (!deep && this.typing > 0.5) break;                  // typing woke him
          if (!deep && env.cursor.speed > 2600 && Math.hypot(env.cursor.x - this.x, env.cursor.y - (this.y - 50 * this.s)) < 120 * this.s) break;
        }
      } finally {
        this.sleeping = false;
      }
      this.wakeAt = 0;
      if (this.caged && this.env.cageOpen && this.stiff) { yield* this.wakeUp(); return; }    // woken in the cage: the full stretch
      this.stiff = false;
      this.set({ blink: 0.6, headDY: 3, headDX: 0, fluff: 0.5, squash: 0.2, headRot: 0, farFoot: 0 });
      yield* this.wait(0.5);
      this.resetPose();
      if (Math.random() < 0.6) yield* this.stretch(); else yield* this.yawn();
    }
    *beg() {
      this.attn = 1;
      this.set({ neck: 0.8, headRot: -0.1 });
      yield* this.wait(0.3);
      const dur = this.host.say('…snack?', { soft: true });
      yield* this.talk(clamp(dur, 0.5, 1.4));
      yield* this.wait(1.2);
    }

    // ------------------------------------------------------------ reactions
    *startled() {
      this.busy = true;
      this.host.sfx('flap');
      this.excite = 1;
      this.perch = null;
      this.mode = 'air';
      this.set({ flight: 0.6, wingOpen: 1, tailFan: 1 });
      this.y = this.onScreenY(this.y - 6 * this.s);
      const hx = this.x;
      const hy = this.onScreenY(this.y - 26 * this.s);
      yield* this.hover(0.35, () => ({ x: hx, y: hy }));
      // prefer something close by
      const alt = W.nearestPerch(this.env.perches, this.x, this.y);
      if (alt) yield* this.flyTo(this.perchTarget(this.refFor(alt.perch, this.spot(alt.perch, alt.x))));
      this.excite = 0;
    }
    *greet(big) {
      this.attn = 1;
      this.excite = 1;
      const c = this.env.cursor;
      if (Math.abs(c.x - this.x) > 30) this.face(c.x - this.x);
      let t = 0;
      this.host.sfx('chirp');
      while (t < (big ? 1.2 : 0.6)) {
        yield;
        t += this.dt;
        this.tp.wingOpen = 1;
        this.tp.wingAngle = 0.55 + 0.4 * Math.sin(t * 38);
        this.tp.neck = 0.7;
        this.tp.squash = 0.3 * Math.abs(Math.sin(t * 12));
        this.tp.crest = 1;
      }
      this.set({ wingOpen: 0, squash: 0, crest: 0 });
      const ws = this.bird.words || [];
      const hello = ws.find((w) => /hello|hi\b|hey|اهلا|أهلا|مرحبا|ازيك|إزيك/i.test(w.text)) || this.chooseWord();
      if (hello && this.state.settings.words !== false) yield* this.speak(hello);
      this.excite = 0;
    }
    *petted() {
      this.lookFree = false;
      this.stat('pets');
      let purr = 0;
      while (this.petT > 0) {
        yield;
        this.petT -= this.dt;
        purr -= this.dt;
        if (purr <= 0) { purr = 1.4; this.host.sfx('purr'); if (Math.random() < 0.5) this.host.particle('heart'); }
        this.set({ fluff: 0.75, happy: 1, headRot: 0.42 + Math.sin(this.t * 5) * 0.05, headDY: 8, headDX: 3, crest: 1, squash: 0.3 });
        this.mood.joy = clamp(this.mood.joy + this.dt * 0.05, 0, 1);
      }
      this.set({ fluff: 0.3, happy: 0, headRot: 0, headDY: 0, headDX: 0, crest: 0, squash: 0 });
      yield* this.wait(0.4);
    }
    *poked() {
      // a click on him
      this.attn = 1;
      this.set({ neck: 0.7, headRot: -0.15, crest: 0.6 });
      yield* this.wait(0.2);
      if (Math.random() < 0.6 && (this.bird.words || []).length && this.state.settings.words !== false) yield* this.speak(this.chooseWord());
      else { this.host.sfx('chirp'); this.set({ beakOpen: 0.7 }); yield* this.wait(0.2); this.set({ beakOpen: 0 }); }
      this.set({ neck: 0, crest: 0, headRot: 0 });
      yield* this.wait(0.2);
    }
    // Picked up: he flies along with the pointer, turning to face the way he is
    // taken, legs trailing behind like a pendulum; he hovers when you hold still.
    *held() {
      this.busy = true;
      this.lookFree = false;
      this.perch = null;
      this.mode = 'held';
      this.host.sfx('chirp');
      const s = this.s;
      let ox = this.x - this.env.cursor.x;          // start where you took hold of him...
      let oy = this.y - this.env.cursor.y;
      const restY = 46 * s;                         // ...and settle with the pointer on his shoulders
      let vx = 0;
      let vy = 0;
      let swing = 0;
      let swingV = 0;
      let phase = 0;
      let turnT = 0;
      while (this.grab) {
        yield;
        if (!this.grab) break;
        const dt = this.dt;
        const c = this.env.cursor;
        ox += (0 - ox) * Math.min(1, dt * 9);
        oy += (restY - oy) * Math.min(1, dt * 9);
        const tx = c.x + ox;
        const ty = this.onScreenY(c.y + oy);
        const k = Math.min(1, dt * 32);
        const nx = this.x + (tx - this.x) * k;
        const ny = this.y + (ty - this.y) * k;
        vx = lerp(vx, (nx - this.x) / Math.max(dt, 0.001), 0.3);
        vy = lerp(vy, (ny - this.y) / Math.max(dt, 0.001), 0.3);
        this.x = nx;
        this.y = ny;
        const fast = clamp(Math.hypot(vx, vy) / (820 * this.k), 0, 1);
        turnT -= dt;
        if (Math.abs(vx) > 110 * this.k && sign(vx) !== this.facing && turnT <= 0) { this.face(vx); turnT = 0.2; swing = -swing; }
        // legs lag behind the movement and swing back when it stops
        const pull = -clamp((vx * this.facing) / (620 * this.k), -1, 1);
        swingV += ((pull - swing) * 85 - swingV * 8) * dt;
        swing = clamp(swing + swingV * dt, -1.3, 1.3);
        phase += dt * (6.5 + fast * 5) * 2 * PI;
        this.set({
          flight: 0.16 + fast * 0.66, dangle: 1 - fast * 0.85, wingOpen: 1, crest: fast, tailFan: 0.4 + 0.6 * fast,
          neck: 0.3, beakOpen: fast > 0.75 ? 0.4 : 0, legSwing: clamp(swing, -1, 1),
          wingAngle: 0.12 + Math.sin(phase) * (0.55 + 0.4 * fast),
          bodyTilt: clamp(vy / (1500 * this.k), -0.35, 0.4) * (0.35 + 0.65 * fast) - swing * 0.2 * (1 - fast),
        });
      }
      // let go: step onto a perch right under him, else flutter to the nearest
      this.set({ dangle: 0, legSwing: 0 });
      const near = W.nearestPerch(this.env.perches, this.x, this.y, (p) => p.y >= this.y - 40 * this.s);
      this.mode = 'air';
      if (near && near.dist < 60 * this.s) {
        yield* this.flyTo(this.perchTarget(this.refFor(near.perch, this.spot(near.perch, near.x))), { minT: 0.18, arc: 0.3 });
      } else {
        const any = near || W.nearestPerch(this.env.perches, this.x, this.y);
        if (any) yield* this.flyTo(this.perchTarget(this.refFor(any.perch, this.spot(any.perch, any.x))));
      }
      this.busy = false;
    }
    // rides on the pointer for a moment after being called
    *onCursor() {
      this.busy = true;
      this.mode = 'cursor';
      this.perch = null;
      this.set({ flight: 0, wingOpen: 0 });
      let t = 0;
      const dur = rnd(3.5, 5.5);
      let said = false;
      while (t < dur) {
        yield;
        t += this.dt;
        const c = this.env.cursor;
        const tx = c.x + 16 * this.s * 0 + 9;
        const ty = this.onScreenY(c.y + 3);
        this.x += (tx - this.x) * Math.min(1, this.dt * 26);
        this.y += (ty - this.y) * Math.min(1, this.dt * 26);
        const sp = Math.min(1, c.speed / 1400);
        this.set({ wingOpen: sp > 0.3 ? 0.85 : 0, wingAngle: 0.55 + 0.35 * Math.sin(this.t * 40), crest: sp, squash: 0.15 });
        if (!said && t > 0.5) { said = true; this.host.sfx('chirp'); this.host.particle('heart'); }
        if (c.down || this.typing > 0.6 || c.speed > 3800) break;
      }
      this.mode = 'air';
      const near = W.nearestPerch(this.env.perches, this.x, this.y);
      if (near) yield* this.flyTo(this.perchTarget(this.refFor(near.perch, near.x)));
      this.busy = false;
    }
    // ride: land on the pointer itself (only one bird does that at a time)
    *comeHere(ride) {
      this.busy = true;
      this.attn = 1;
      this.set({ neck: 1, crest: 0.7 });
      this.host.sfx('chirp');
      yield* this.wait(0.22);
      if (this.caged && !this.env.cageOpen) {
        // shut in: all he can do is make a fuss
        let t = 0;
        while (t < 0.9) {
          yield;
          t += this.dt;
          this.tp.wingOpen = 1;
          this.tp.wingAngle = 0.55 + 0.4 * Math.sin(t * 38);
          this.tp.squash = 0.3 * Math.abs(Math.sin(t * 12));
        }
        this.set({ wingOpen: 0, squash: 0, neck: 0, crest: 0 });
        this.busy = false;
        return;
      }
      const c = this.env.cursor;
      const near = W.nearestPerch(this.env.perches, c.x, c.y, (p) => p.kind !== 'cage');
      if (near && (near.dist < 150 * this.s || ride === false)) {
        yield* this.flyTo(this.perchTarget(this.refFor(near.perch, this.spot(near.perch, near.x))), { speed: 700, rush: true });
        const cc = this.env.cursor;
        if (Math.abs(cc.x - this.x) > 20) this.face(cc.x - this.x);
        yield* this.greet(false);
      } else {
        yield* this.flyTo(() => ({ x: this.env.cursor.x + 9, y: this.onScreenY(this.env.cursor.y + 3) }), { speed: 720, hover: true, rush: true });
        yield* this.onCursor();
        yield* this.greet(false);
      }
      this.stat('calls');
      this.busy = false;
    }
    *eatTreat() {
      const tr = this.env.treat;
      if (!tr || tr.state !== 'landed' || !tr.perch) return;
      this.busy = true;
      this.attn = 0;
      this.excite = 0.7;
      const p = tr.perch;
      const side = this.x <= tr.x ? -1 : 1;                 // which side of the treat to stand on
      const off = 54 * this.s;                               // his beak reaches this far when he bends down
      let sx = tr.x + side * off;
      if (sx < p.x1 + 4 || sx > p.x2 - 4) sx = tr.x - side * off;
      sx = clamp(sx, p.x1 + 2, p.x2 - 2);
      const same = this.mode === 'perch' && this.perch && this.perch.kind === p.kind && this.perch.winId === p.winId && (p.kind !== 'floor' || this.perch.id === p.id);
      if (same && Math.abs(sx - this.x) < 170 * this.s) yield* this.walkTo(sx);
      else yield* this.flyTo(this.perchTarget(this.refFor(p, sx)), { speed: 640 });
      if (!this.env.treat) { this.busy = false; return; }
      this.face(this.env.treat.x - this.x);
      this.lookFree = false;
      this.set({ bodyTilt: 0.8, headRot: 0.9, headDY: 14, squash: 0.6, beakOpen: 0.7 });
      yield* this.wait(0.32);
      const kind = this.host.takeTreat();
      if (!kind) { this.resetPose(); this.busy = false; return; }
      this.host.sfx('click');
      this.set({ item: kind, itemAt: 'beak', itemBite: 0, beakOpen: 0.3 });
      yield* this.wait(0.12);
      this.set({ bodyTilt: 0, headRot: 0, headDY: 0, squash: 0 });
      yield* this.wait(0.4);
      this.set({ reach: 1, reachTo: 'chest' });
      yield* this.wait(0.3);
      this.set({ itemAt: 'foot', headRot: 0.7, headDY: 10, headDX: 3, beakOpen: 0 });
      let t = 0;
      let crunch = 0.2;
      while (t < 2.8) {
        yield;
        t += this.dt;
        crunch -= this.dt;
        this.tp.itemBite = clamp(t / 2.6, 0, 1);
        this.tp.beakOpen = 0.15 + 0.5 * Math.abs(Math.sin(t * 15));
        this.tp.headDY = 10 + Math.sin(t * 15) * 1.2;
        if (crunch <= 0) { crunch = rnd(0.28, 0.5); this.host.sfx('crunch'); this.host.particle('crumb'); }
      }
      this.set({ item: null, reach: 0, headRot: 0, headDY: 0, headDX: 0, beakOpen: 0, itemBite: 0 });
      this.mood.hunger = clamp(this.mood.hunger - 0.5, 0, 1);
      this.mood.joy = clamp(this.mood.joy + 0.15, 0, 1);
      this.stat('treats');
      yield* this.wait(0.35);
      this.host.sfx('chirp');
      this.host.particle('heart');
      yield* this.shake();
      this.excite = 0;
      this.busy = false;
    }
    // the cursor heist
    *steal(asked) {
      const env = this.env;
      this.busy = true;
      this.lookFree = false;
      this.excite = 1;
      this.lastSteal = this.t;
      const s = this.s;
      const beak = () => ({ x: this.anchors.beak.x * s, y: this.anchors.beak.y * s });
      const flightBeak = { x: 64 * s, y: -52 * s };       // where the beak is, relative to his feet point, in flight
      // 1. swoop to the pointer
      yield* this.flyTo(() => {
        const c = this.env.cursor;
        const dir = c.x >= this.x ? 1 : -1;
        return { x: c.x - dir * flightBeak.x, y: this.onScreenY(c.y - flightBeak.y) };
      }, { speed: 760, hover: true, arc: 0.5 });
      if (this.env.cursor.down) { this.excite = 0; this.busy = false; yield* this.backToPerch(); return; }
      // 2. grab
      this.set({ beakOpen: 1 });
      yield* this.hover(0.12);
      this.set({ beakOpen: 0.25 });
      this.host.sfx('click');
      if (!env.real) this.tp.item = 'cursor';
      // 3. carry it off
      const d = this.displayAt(this.x, this.y - 40 * s);
      const ang = rnd(-PI * 0.85, -PI * 0.15);
      const dist = rnd(240, 400) * this.k;
      const dest = {
        x: clamp(this.x + Math.cos(ang) * dist * (Math.random() < 0.5 ? 1 : -1), d.wx + 120 * s, d.wx + d.ww - 120 * s),
        y: clamp(this.y + Math.sin(ang) * dist, d.wy + 150 * s, d.wy + d.wh - 60 * s),
      };
      const hist = [];
      let tug = 0;
      let lost = false;
      let carrying = true;
      const carry = this.flyTo(() => dest, { speed: 330, hover: true, arc: 0.4, minT: 0.9 });
      let grace = 0.12;
      for (;;) {
        const r = carry.next();
        if (r.done) break;
        yield;
        if (!carrying) continue;
        const c = this.env.cursor;
        grace -= this.dt;
        if (hist.length && grace <= 0) {
          let dm = Infinity;
          for (const h of hist) dm = Math.min(dm, Math.hypot(c.x - h.x, c.y - h.y));
          if (dm > 14) tug += dm; else tug *= 0.85;
          if (tug > 110 || c.down) { lost = true; carrying = false; this.tp.item = null; break; }
        }
        const b = beak();
        const want = { x: this.x + b.x, y: this.y + b.y };
        hist.push(want);
        if (hist.length > 8) hist.shift();
        this.host.setCursor(want.x, want.y);
      }
      try { carry.return(); } catch (e) {}
      this.tp.item = null;
      this.stat('heists');
      if (lost) {
        // you won the tug of war
        this.host.sfx('squawk');
        this.set({ crest: 1, beakOpen: 0.8 });
        yield* this.hover(0.35);
        this.set({ beakOpen: 0 });
      } else {
        this.set({ beakOpen: 0.9 });
        this.host.sfx('chirp');
        this.host.sfx('chirp', 0.16);
        yield* this.hover(0.3);
        this.set({ beakOpen: 0 });
        this.mood.joy = clamp(this.mood.joy + 0.1, 0, 1);
      }
      yield* this.backToPerch();
      if (!lost) {
        const c = this.env.cursor;
        if (Math.abs(c.x - this.x) > 20) this.face(c.x - this.x);
        this.attn = 1;
        this.set({ crest: 0.8, happy: 1, fluff: 0.3 });
        yield* this.wait(0.9);
        this.set({ crest: 0, happy: 0, fluff: 0 });
      }
      this.excite = 0;
      this.busy = false;
      void asked;
    }
    *backToPerch() {
      const ps = this.env.perches;
      const near = W.nearestPerch(ps, this.x, this.y, (p) => p.kind === 'window') || W.nearestPerch(ps, this.x, this.y, (p) => p.kind !== 'cage');
      const any = near && near.dist < 700 * this.k ? near : W.nearestPerch(ps, this.x, this.y, (p) => p.kind !== 'cage') || W.nearestPerch(ps, this.x, this.y);
      if (!any) return;
      if (any.perch.kind === 'cage') { yield* this.goHome(); return; }
      yield* this.flyTo(this.perchTarget(this.refFor(any.perch, this.spot(any.perch, any.x))));
    }
    *announce(text, repeat) {
      this.busy = true;
      const c = this.env.cursor;
      const shutIn = this.caged && !this.env.cageOpen;
      const near = shutIn ? null : W.nearestPerch(this.env.perches, c.x, c.y, (p) => p.kind !== 'cage');
      if (near && !(this.mode === 'perch' && Math.hypot(this.x - near.x, this.y - near.perch.y) < 80)) {
        yield* this.flyTo(this.perchTarget(this.refFor(near.perch, this.spot(near.perch, near.x))), { speed: 700, rush: true });
      }
      const cc = this.env.cursor;
      if (Math.abs(cc.x - this.x) > 20) this.face(cc.x - this.x);
      this.excite = 1;
      for (let i = 0; i < (repeat || 2); i++) {
        this.set({ wingOpen: 1, wingAngle: 0.8, crest: 1, neck: 0.8, item: 'note' });
        if (i === 0) {
          // his own call first, to get your attention
          const d0 = this.host.scream();
          this.set({ beakOpen: 0.9 });
          yield* this.wait(clamp(d0, 0.3, 1.8));
          this.set({ beakOpen: 0 });
        } else {
          this.host.sfx('squawk');
          yield* this.wait(0.3);
        }
        this.set({ wingOpen: 0 });
        const dur = this.host.say(text, { sticky: 4.5 });
        yield* this.talk(clamp(dur, 0.6, 2));
        yield* this.wait(1.1);
      }
      this.set({ item: null, crest: 0, neck: 0 });
      this.excite = 0;
      this.busy = false;
    }
    // his loud call
    *scream() {
      this.lookFree = false;
      this.set({ neck: 1, headRot: -0.32, crest: 1, squash: -0.3, wingOpen: 0.3, wingAngle: 0.5 });
      yield* this.wait(0.2);
      const dur = clamp(this.host.scream(), 0.3, 3);
      let t = 0;
      while (t < dur) {
        yield;
        t += this.dt;
        this.tp.beakOpen = 0.78 + 0.22 * Math.sin(t * 38);
        this.tp.headRot = -0.32 + Math.sin(t * 23) * 0.04;
      }
      this.set({ beakOpen: 0, neck: 0, headRot: 0, crest: 0, squash: 0, wingOpen: 0 });
      yield* this.wait(0.3);
    }
    // answering the other bird
    *reply() {
      this.set({ neck: 0.6, headRot: -0.12 });
      yield* this.wait(0.12);
      this.host.sfx('chirp');
      this.set({ beakOpen: 0.7 });
      yield* this.wait(0.2);
      this.set({ beakOpen: 0, neck: 0, headRot: 0 });
      yield* this.wait(0.15);
    }
    *learn(word) {
      // you just gave him a new word: he tries it out at once
      this.attn = 1;
      const c = this.env.cursor;
      if (Math.abs(c.x - this.x) > 30) this.face(c.x - this.x);
      this.set({ neck: 0.9, headRot: -0.3, crest: 0.5 });
      yield* this.wait(0.5);
      this.set({ neck: 0.3, headRot: 0, crest: 0 });
      yield* this.speak(word);
    }
    *intro(kind) {
      // first launch: a hello, then how to open the cage and where the menu is
      this.busy = true;
      yield* this.wait(0.6);
      if (kind === 'full') { yield* this.greet(true); yield* this.wait(0.4); }
      if (this.caged && !this.env.cageOpen) {
        const d0 = this.host.say('Click the cage to let me out!', { sticky: 6, hint: true });
        yield* this.talk(Math.min(1.2, d0));
        if (this.host.introDone) this.host.introDone();     // it has been seen: do not start over if he is interrupted now
        yield* this.wait(5.2);
      }
      const d1 = this.host.say('Right-click me for more', { sticky: 5, hint: true });
      yield* this.talk(Math.min(1.2, d1));
      yield* this.wait(3.5);
      if (this.host.introDone) this.host.introDone();
      this.busy = false;
    }

    // ------------------------------------------------------------ deciding
    handleEvents() {
      if (!this.events.length) return;
      const evs = this.events;
      this.events = [];
      const env = this.env;
      const shutIn = () => this.caged && !env.cageOpen;
      for (const { ev, data } of evs) {
        if (ev === 'grab') { this.grab = data || {}; this.start('held', this.held()); continue; }
        if (ev === 'release') { this.grab = null; continue; }
        if (this.mode === 'held') continue;
        switch (ev) {
          case 'pet':
            this.petT = 1.1;
            if (this.actName !== 'petted' && this.mode === 'perch' && !this.busy) this.start('petted', this.petted());
            break;
          case 'poke':
            if (this.mode === 'perch' && !this.busy) this.start('poked', this.poked());
            break;
          case 'call': this.start('comeHere', this.comeHere(!data || data.ride !== false)); break;
          case 'treat':
            if (shutIn()) break;
            if (!this.busy || this.sleeping) this.start('eat', this.eatTreat());
            else this.pendingTreat = true;
            break;
          // things he does standing up wait until he has landed
          case 'dance': case 'sing': case 'nap': case 'speak': case 'scream':
            if (this.mode !== 'perch') { this.queued = { ev, data }; break; }
            if (ev === 'dance') this.start('dance', this.dance(9, false));
            else if (ev === 'sing') this.start('sing', this.sing(false));
            else if (ev === 'nap') this.start('nap', this.nap(false));
            else if (ev === 'scream') this.start('scream', this.scream());
            else { const w = this.chooseWord(); if (w) this.start('speak', this.speak(w)); }
            break;
          case 'reply': if (this.mode === 'perch' && !this.busy && !this.sleeping && this.actName !== 'petted') this.start('reply', this.reply()); break;
          case 'lap': if (!shutIn()) this.start('lap', this.lap()); break;
          case 'home': if (this.mode === 'perch' || this.mode === 'air') this.start('home', this.goHome()); break;
          case 'steal': if (!shutIn()) this.start('steal', this.steal(true)); break;
          case 'learn': if (this.mode === 'perch') this.start('learn', this.learn(data)); else this.pendingLearn = data; break;
          case 'announce': this.start('announce', this.announce(data.text, data.repeat)); break;
          case 'quiet': this.quietUntil = data.until; if (data.until > env.now && !this.caged) this.start('home', this.goHome()); break;
          case 'flee': if (this.mode === 'perch' && !this.caged) this.start('startled', this.startled()); break;
          // the cage door
          case 'cageOpened':
            this.wantOut = this.t + rnd(0.5, 3.5) + (data && data.late ? rnd(1, 3) : 0);
            this.wakeAt = this.t + rnd(0.25, 0.7) + (data && data.late ? rnd(0.7, 1.5) : 0);    // they do not wake in step
            break;
          case 'cageClosed':
            this.wantOut = 0;
            this.wakeAt = 0;
            if (!this.caged && !this.busy) this.start('home', this.goHome());
            break;
          default: break;
        }
      }
    }

    choose() {
      const env = this.env;
      const st = this.state.settings;
      if (this.mode !== 'perch' || !this.perch) {
        if (this.mode === 'held') return this.start('held', this.held());
        if (!env.cageOpen && env.perches.some((p) => p.kind === 'cage')) return this.start('home', this.goHome());
        return this.start('recover', this.backToPerch());
      }
      const caged = this.perch.kind === 'cage';
      const hasCage = caged || env.perches.some((p) => p.kind === 'cage');
      // the door is shut (or closing): everybody home
      if (!env.cageOpen && !caged && hasCage) return this.start('home', this.goHome());
      const shutIn = caged && !env.cageOpen;
      // the hello and the hints wait until someone is actually at the PC
      if (this.firstRun && env.userIdle < 30) { this.firstRun = false; return this.start('intro', this.intro(this.introKind)); }
      if (this.pendingLearn) { const w = this.pendingLearn; this.pendingLearn = null; return this.start('learn', this.learn(w)); }
      if (this.queued) { const q = this.queued; this.queued = null; this.events.push(q); this.handleEvents(); if (this.act) return; }
      if (!shutIn && env.treat && env.treat.state === 'landed') return this.start('eat', this.eatTreat());
      const close = this.crowded();
      if (close) return this.start('wander', this.makeRoom(close));
      // behind a shut door he sleeps
      if (shutIn) return this.start('sleep', this.cageSleep());
      const quiet = this.quietUntil > env.now;
      const night = env.hour >= 23 || env.hour < 6;
      const idle = env.userIdle;
      if (quiet) {
        if (!caged && hasCage) return this.start('home', this.goHome());
        return this.start('nap', this.nap(false));
      }
      if (idle > 240 || (night && idle > 75) || this.mood.energy < 0.1) {
        // he goes back to his cage to sleep
        if (!caged && hasCage && idle > 60) return this.start('home', this.goHome());
        return this.start('sleep', this.nap(idle > 60));
      }
      // the door has just been opened: out he comes, climbing up to the top of the cage...
      if (caged && env.cageOpen && env.cageReady && this.wantOut && this.t > this.wantOut) {
        this.wantOut = 0;
        return this.start('climb', this.climbOut());
      }
      // ...and from up there he flies off
      if (this.perch.kind === 'cagetop' && this.wantOut && this.t > this.wantOut) {
        this.wantOut = 0;
        return this.start('fly', this.flySomewhere('out'));
      }
      if (st.music && env.music && env.music.on && this.typing < 0.2 && Math.random() < 0.6) return this.start('groove', this.dance(rnd(6, 14), true));
      // his loud call, now and then
      const sc = st.screams || 'rare';
      if (!this.nextScream) this.nextScream = this.t + rnd(240, 900);
      if (sc !== 'never' && this.t > this.nextScream && idle < 180 && this.typing < 0.2) {
        this.nextScream = this.t + (sc === 'often' ? rnd(300, 700) : rnd(1200, 2400)) / (this.temper.scream || 1);
        return this.start('scream', this.scream());
      }
      // the occasional cursor heist: only when the pointer has been resting
      if (!this.nextSteal0) { this.nextSteal0 = true; this.nextSteal = this.t + rnd(1000, 1700) * (env.flock || 1); }
      if (st.mischief && env.real && !shutIn && !env.cursorBusy && this.t > this.nextSteal && env.cursor.still > 7 && env.cursor.still < 45 &&
          idle < 60 && this.typing < 0.05 && !env.cursor.down && Math.random() < 0.25) {
        this.nextSteal = this.t + rnd(2400, 4500) * (env.flock || 1);
        return this.start('steal', this.steal(false));
      }
      const typing = this.typing > 0.25;
      const stale = this.t - this.perchSince > 70;
      const cDist = Math.hypot(env.cursor.x - this.x, env.cursor.y - (this.y - 50 * this.s));
      const T = this.temper;
      const w = [
        ['look', 26], ['vibe', typing ? 40 : 10], ['watch', (cDist < 380 * this.k ? 16 : 6) * T.watch],
        ['preen', 11 * T.preen], ['scratch', 6], ['stretch', 4], ['shake', 4 * T.shake], ['peck', caged ? 0 : 5],
        ['yawn', this.mood.energy < 0.4 ? 6 : 1.5],
        ['wander', (typing ? 3 : 12) * T.wander * (caged ? 0.35 : 1)],
        ['fly', shutIn ? 0 : ((typing ? 0.6 : 5) + (stale ? 9 : 0)) * T.fly],
        ['chatter', (typing ? 2 : 5) * (0.6 + this.mood.joy) * T.chatter],
        ['beg', this.mood.hunger > 0.8 && !shutIn ? 5 : 0],
        ['nap', idle > 45 ? 9 : this.mood.energy < 0.3 ? 5 : 0],
      ];
      let total = 0;
      for (const [, n] of w) total += n;
      let r = Math.random() * total;
      let name = 'look';
      for (const [nm, n] of w) { r -= n; if (r <= 0) { name = nm; break; } }
      const map = {
        look: () => this.lookAround(), vibe: () => this.vibe(), watch: () => this.watchCursor(), preen: () => this.preen(),
        scratch: () => this.scratch(), stretch: () => this.stretch(), shake: () => this.shake(), peck: () => this.peck(),
        yawn: () => this.yawn(), wander: () => this.wander(), chatter: () => this.chatter(),
        fly: () => (caged && env.cageReady && Math.random() < 0.5 ? this.climbOut() : this.flySomewhere()),
        beg: () => this.beg(), nap: () => this.nap(false),
      };
      this.start(name, map[name]());
    }

    // ------------------------------------------------------------ legs
    // His feet stay planted where they are while the body moves over them. When
    // one ends up too far from where it belongs, it is lifted and swung to a new
    // spot, one foot at a time, so every walk, turn and shuffle is made of steps.
    stepFeet(dt, o) {
      const f = this.facing;
      const feet = this.feet;
      if (this.mode !== 'perch') {
        for (let i = 0; i < 2; i++) { feet[i].u = f * FOOT_HOME[i]; feet[i].sw = null; feet[i].lift = 0; }
        this.walkDX = 0; this.walkV = 0; this.waddle = 0;
        return;
      }
      const moved = this.walkDX / this.s;
      this.walkDX = 0;
      this.walkV = lerp(this.walkV, moved / Math.max(dt, 0.001), 0.35);
      this.stillT = Math.abs(moved) > 1e-4 ? 0 : this.stillT + dt;
      this.stepCool -= dt;
      let swinging = false;
      for (let i = 0; i < 2; i++) {
        const ft = feet[i];
        const home = f * FOOT_HOME[i];
        if (ft.sw) {
          const w = ft.sw;
          w.t += dt;
          w.from -= moved;
          const k = Math.min(1, w.t / w.T);
          const to = home + clamp(this.walkV * w.T * 0.5, -8, 8);     // put it down a little ahead of where he is going
          ft.u = lerp(w.from, to, k * k * (3 - 2 * k));
          ft.lift = Math.sin(k * PI) * w.h;
          if (k >= 1) { ft.sw = null; ft.lift = 0; this.stepCool = 0.025; } else swinging = true;
        } else {
          ft.u -= moved;
        }
      }
      if (!swinging && this.stepCool <= 0) {
        let best = -1;
        let far = 0;
        for (let i = 0; i < 2; i++) {
          const e = Math.abs(feet[i].u - f * FOOT_HOME[i]);
          if (e > far) { far = e; best = i; }
        }
        if (far > 24) {
          for (let i = 0; i < 2; i++) feet[i].u = f * FOOT_HOME[i];       // he was moved bodily: no steps can cover that
        } else if (best >= 0 && far > (this.stillT > 0.2 ? 1 : 6.5)) {
          const ft = feet[best];
          ft.sw = { t: 0, T: clamp(0.2 - Math.abs(this.walkV) * 0.0012, 0.13, 0.2), from: ft.u, h: clamp(3.5 + far * 0.3, 4, 7.5) };
        }
      }
      o.nfX = feet[0].u * f - FOOT_HOME[0];
      o.nfY = feet[0].lift;
      o.ffX = feet[1].u * f - FOOT_HOME[1];
      o.ffY = feet[1].lift;
      // the body rocks over the standing foot and dips a little with each step
      const sw0 = feet[0].sw;
      const sw1 = feet[1].sw;
      const rock = sw0 ? Math.sin(Math.min(1, sw0.t / sw0.T) * PI) : sw1 ? -Math.sin(Math.min(1, sw1.t / sw1.T) * PI) : 0;
      this.waddle = lerp(this.waddle, rock, 1 - Math.exp(-dt * 28));
      o.sway -= this.waddle * 0.34;
      o.squash += Math.abs(this.waddle) * 0.1;
      o.headDX += this.waddle * 0.9;
    }

    // ------------------------------------------------------------ the frame
    update(dt, env) {
      this.dt = dt;
      this.env = env;
      this.t += dt;
      const s = this.s;

      // follow the thing he is standing on
      if (this.mode === 'perch' && this.perch) {
        const pos = this.resolveRef(this.perch);
        let ok = !!pos;
        if (pos) {
          const moved = Math.hypot(pos.x - this.x, pos.y - this.y);
          this.perchSpeed = lerp(this.perchSpeed, moved / Math.max(dt, 0.001), 0.35);
          this.x = pos.x;
          this.y = pos.y;
          if (this.perchSpeed < 40) ok = !!W.findPerchAt(env.perches, this.perch, this.x, 16);
        }
        this.badPerch = ok ? 0 : this.badPerch + dt;
        if (this.badPerch > 0.55 && this.actName !== 'startled') { this.badPerch = 0; this.start('startled', this.startled()); }
      } else {
        this.perchSpeed = 0;
      }

      // typing energy and the nod
      if (env.keys > 0 && this.state.settings.typingBob !== false && !this.sleeping) {
        this.nodV += Math.min(env.keys, 3) * 9.5;
        this.typing = clamp(this.typing + env.keys * 0.085, 0, 1);
      } else if (env.keys > 0) {
        this.typing = clamp(this.typing + env.keys * 0.085, 0, 1);
      }
      this.typing = Math.max(0, this.typing - dt * 0.33);
      this.groove = lerp(this.groove, this.typing > 0.6 ? 1 : 0, 1 - Math.exp(-dt * 0.5));
      if (env.music && env.music.onset && this.actName === 'groove') this.nodV += 7;
      const kk = 210;
      const cc = 15;
      // small fixed steps keep the spring stable whatever the frame rate
      for (let left = dt; left > 1e-6; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120);
        this.nodV += (-kk * this.nod - cc * this.nodV) * h;
        this.nod += this.nodV * h;
      }
      this.nod = clamp(this.nod, -1.2, 1.6);

      // slow drifts
      this.mood.hunger = clamp(this.mood.hunger + dt / 9000, 0, 1);
      this.mood.energy = clamp(this.mood.energy - dt / 14000, 0, 1);
      this.mood.joy = lerp(this.mood.joy, 0.55, 1 - Math.exp(-dt / 1800));

      // coming back after a break
      if (this.lastUserIdle > 300 && env.userIdle < 3 && !this.busy && this.mode === 'perch' && this.quietUntil <= env.now && !this.sleeping) {
        if (this.firstRun) { this.firstRun = false; this.start('intro', this.intro(this.introKind)); }
        else this.start('greet', this.greet(true));
      }
      this.lastUserIdle = env.userIdle;

      this.handleEvents();
      if (this.pendingTreat && !this.busy) { this.pendingTreat = false; if (env.treat) this.start('eat', this.eatTreat()); }
      if (!this.act) this.choose();
      let guard = 0;
      while (this.act && guard++ < 3) {
        const r = this.act.next();
        if (!r.done) break;
        this.act = null;
        this.actName = 'none';
        this.busy = false;
        this.choose();
      }

      // smooth the pose toward its target
      const tp = this.tp;
      const p = this.pose;
      for (const key of NUMERIC) {
        const rate = RATE[key] || 13;
        p[key] += (tp[key] - p[key]) * (1 - Math.exp(-dt * rate));
      }
      p.item = tp.item; p.itemAt = tp.itemAt; p.reachTo = tp.reachTo;

      // layers on top
      const o = Object.assign(this.out, p);
      o.facing = this.facing;
      o.breathe = Math.sin(this.t * (this.sleeping ? 1.3 : 2.1));
      // blinking
      this.blinkT -= dt;
      if (this.blinkT <= 0) { this.blinkT = rnd(2.2, 6.5); this.blinkA = 0.17; }
      if (this.blinkA > 0) { this.blinkA -= dt; o.blink = Math.max(o.blink, Math.sin((1 - this.blinkA / 0.17) * PI)); }
      // nod to the typing
      const nod = this.sleeping ? 0 : this.nod;
      if (this.mode === 'perch') {
        o.headDY += nod * 7.5;
        o.headDX += nod * 2.5;
        o.headRot += nod * 0.26;
        o.squash += Math.max(0, nod) * 0.3 + this.groove * 0.12 * (1 + Math.sin(this.t * 9));
        if (this.groove > 0.3 && this.lookFree) { o.sway += Math.sin(this.t * 4.5) * 0.35 * this.groove; o.crest = Math.max(o.crest, this.groove * 0.7); }
      }
      // turning round does a little dip
      if (this.turnSquash > 0) { this.turnSquash = Math.max(0, this.turnSquash - dt * 6); o.squash += this.turnSquash * 0.55; }
      // riding a window that is being dragged
      this.balance = lerp(this.balance, clamp((this.perchSpeed - 180) / 900, 0, 1), 1 - Math.exp(-dt * 9));
      if (this.balance > 0.05 && this.mode === 'perch') {
        o.wingOpen = Math.max(o.wingOpen, this.balance);
        o.wingAngle = 0.55 + 0.35 * Math.sin(this.t * 42);
        o.crest = Math.max(o.crest, this.balance);
        o.squash += this.balance * 0.4;
        o.tailFan = Math.max(o.tailFan, this.balance);
      }
      this.stepFeet(dt, o);
      // eyes on the pointer
      const hx = this.x + this.facing * 14 * s;
      const hy = this.y - 80 * s;
      const dx = (env.cursor.x - hx) * this.facing;
      const dy = env.cursor.y - hy;
      const dist = Math.hypot(dx, dy);
      if (this.lookFree && !this.sleeping) {
        const a = this.attn * clamp(1.2 - dist / (900 * this.k), 0.15, 1);
        o.lookX += clamp(dx / 160, -1, 1) * a;
        o.lookY += clamp(dy / 160, -1, 1) * a;
        if (dx > -40) o.headRot += clamp(Math.atan2(dy, Math.max(60, Math.abs(dx))), -0.5, 0.6) * 0.55 * a;
      }
      o.pupil = lerp(1, 0.58 + 0.1 * Math.sin(this.t * 14), clamp(this.excite, 0, 1));
      return o;
    }
  }

  K.Brain = Brain;
  K.tidy = tidy;
  K.perchKey = pkey;
})();
