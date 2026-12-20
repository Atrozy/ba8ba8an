// ba8ba8an — the world: where can a bird stand on this desktop?
// Pure functions, no DOM, so they can be unit-tested in Node.
(function () {
  'use strict';
  const K = (globalThis.K = globalThis.K || {});

  // subtract [a,b] from a list of [x1,x2] segments
  function subtract(segs, a, b) {
    const out = [];
    for (const [x1, x2] of segs) {
      if (b <= x1 || a >= x2) { out.push([x1, x2]); continue; }
      if (a > x1) out.push([x1, a]);
      if (b < x2) out.push([b, x2]);
    }
    return out;
  }

  // windows: top-most first. Each {id, x, y, w, h, perch:boolean}
  // displays: [{x,y,w,h, wx,wy,ww,wh}] in the same coordinate space
  // opts: {headroom, minWidth, inset}
  function computePerches(windows, displays, opts) {
    const headroom = (opts && opts.headroom) || 110;
    const minWidth = (opts && opts.minWidth) || 50;
    const inset = (opts && opts.inset) || 14;
    const perches = [];
    displays.forEach((d, i) => {
      perches.push({
        id: 'floor:' + i, kind: 'floor', winId: null,
        y: d.wy + d.wh, x1: d.wx + 12, x2: d.wx + d.ww - 12,
      });
    });
    for (let i = 0; i < windows.length; i++) {
      const w = windows[i];
      if (!w.perch || w.w < 150 || w.h < 60) continue;
      const top = w.y;
      // the display this top edge is mostly on
      const cx = w.x + w.w / 2;
      let disp = null;
      for (const d of displays) {
        if (cx >= d.x && cx < d.x + d.w && top >= d.y && top < d.y + d.h) { disp = d; break; }
      }
      if (!disp) {
        for (const d of displays) {
          if (w.x < d.x + d.w && w.x + w.w > d.x && top >= d.y && top < d.y + d.h) { disp = d; break; }
        }
      }
      if (!disp) continue;
      if (top < disp.wy + headroom) continue;            // no room above for a bird
      if (top > disp.wy + disp.wh - 24) continue;        // hidden behind the taskbar
      let segs = [[Math.max(w.x + inset, disp.wx + 8), Math.min(w.x + w.w - inset, disp.wx + disp.ww - 8)]];
      if (segs[0][1] - segs[0][0] < minWidth) continue;
      for (let j = 0; j < i && segs.length; j++) {
        const o = windows[j];
        if (o.y <= top + 3 && o.y + o.h > top - 3) {
          segs = subtract(segs, o.x - 8, o.x + o.w + 8);
        }
      }
      let k = 0;
      for (const [x1, x2] of segs) {
        if (x2 - x1 < minWidth) continue;
        perches.push({ id: 'win:' + w.id + ':' + k++, kind: 'window', winId: w.id, y: top, x1, x2 });
      }
    }
    return perches;
  }

  // Is the feet point (x, y) still on some visible perch of this window / kind?
  function findPerchAt(perches, ref, x, tol) {
    tol = tol || 0;
    for (const p of perches) {
      if (ref.kind !== p.kind) continue;
      if (ref.kind === 'window' && p.winId !== ref.winId) continue;
      if (ref.kind === 'floor' && p.id !== ref.id) continue;
      if (x >= p.x1 - tol && x <= p.x2 + tol) return p;
    }
    return null;
  }

  function nearestPerch(perches, x, y, filter) {
    let best = null;
    let bestD = Infinity;
    for (const p of perches) {
      if (filter && !filter(p)) continue;
      const px = Math.max(p.x1, Math.min(p.x2, x));
      const d = Math.hypot(px - x, (p.y - y) * 1.15);
      if (d < bestD) { bestD = d; best = { perch: p, x: px, dist: d }; }
    }
    return best;
  }

  // first perch directly underneath a point (for things that fall)
  function perchBelow(perches, x, y) {
    let best = null;
    for (const p of perches) {
      if (x < p.x1 || x > p.x2) continue;
      if (p.y < y - 2) continue;
      if (!best || p.y < best.y) best = p;
    }
    return best;
  }

  K.World = { computePerches, findPerchAt, nearestPerch, perchBelow, subtract };
})();
