// ba8ba8an — the cage. A brass cage that stands on the taskbar. The whole front
// is a pair of doors: closed, the birds stay in; open, they come and go.
// Drawn in two layers so birds inside sit behind the front bars.
//
// Units are bird units (the same as the rig); origin = bottom centre of the
// tray, +y down, so everything above the taskbar has negative y.
(function () {
  'use strict';
  const K = (globalThis.K = globalThis.K || {});
  const PI = Math.PI;

  const C = {
    line: 'rgba(48,36,14,0.95)',
    dark: '#8a6a1f',
    mid: '#cfa233',
    light: '#f3d77c',
    back: 'rgba(122,96,38,0.62)',
    wood: '#b98548', woodDark: '#8a5a2c', woodLight: '#dcab6b',
    tray: '#a8802a', trayDark: '#7a5a17', trayLight: '#e2bf5a',
    floor: '#5d4a22',
  };

  // tailDrop: how far the longest tail hangs below the perch; tall: the tallest bird (both in units); width: 140 for one bird, more for two
  function geom(tailDrop, tall, width) {
    const W = width || 140;
    const base = 14;
    const perchH = Math.max(40, tailDrop) + 8;         // perch above the tray
    const wallH = perchH + tall - 2;                   // straight part of the bars
    const arch = 24;
    const ring = 13;
    return {
      W, base, perchH, wallH, arch, ring,
      top: base + wallH,                               // height of the wall top above the taskbar
      height: base + wallH + arch + ring,
      perchY: -(base + perchH),                        // where feet stand
      perchX: W / 2 - 13,                              // perch runs from -perchX to +perchX
      pad: 26,                                         // room at each side for the open doors
    };
  }

  const archY = (G, x) => -G.top - G.arch * Math.sqrt(Math.max(0, 1 - (x / (G.W / 2)) * (x / (G.W / 2))));

  function bar(ctx, x1, y1, x2, y2, w, col, hi) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.lineWidth = w + 1.5; ctx.strokeStyle = C.line; ctx.stroke();
    ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke();
    if (hi) { ctx.lineWidth = Math.max(0.6, w * 0.34); ctx.strokeStyle = hi; ctx.stroke(); }
  }

  function drawBack(ctx, G) {
    const hw = G.W / 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // bars at the back
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = C.back;
    ctx.beginPath();
    for (let i = 1; i < 12; i++) {
      const x = -hw + (G.W / 12) * i;
      ctx.moveTo(x, -G.base);
      ctx.lineTo(x, archY(G, x));
    }
    ctx.moveTo(-hw, -G.top); ctx.lineTo(hw, -G.top);
    ctx.stroke();
    // floor of the cage
    ctx.fillStyle = C.floor;
    ctx.fillRect(-hw + 1, -G.base - 3, G.W - 2, 4);
    // a seed cup on the left wall
    const cy = G.perchY + 16;
    ctx.beginPath();
    ctx.moveTo(-hw + 2, cy); ctx.lineTo(-hw + 20, cy); ctx.lineTo(-hw + 17.5, cy + 11);
    ctx.quadraticCurveTo(-hw + 11, cy + 13.5, -hw + 4.5, cy + 11);
    ctx.closePath();
    ctx.lineWidth = 1.5; ctx.strokeStyle = C.line; ctx.stroke();
    const cg = ctx.createLinearGradient(-hw + 2, 0, -hw + 20, 0);
    cg.addColorStop(0, '#9aa3ad'); cg.addColorStop(0.5, '#e8edf2'); cg.addColorStop(1, '#8d96a0');
    ctx.fillStyle = cg; ctx.fill();
    ctx.beginPath(); ctx.ellipse(-hw + 11, cy, 9, 2.2, 0, 0, PI * 2);
    ctx.fillStyle = '#5a4a2c'; ctx.fill(); ctx.lineWidth = 1.1; ctx.stroke();
    ctx.fillStyle = '#e9dfb7';
    for (const [dx, dy] of [[-3.5, -0.4], [1, 0.4], [4, -0.3]]) { ctx.beginPath(); ctx.arc(-hw + 11 + dx, cy + dy, 1, 0, PI * 2); ctx.fill(); }
    // the perch
    const px = G.perchX + 7;
    ctx.beginPath();
    ctx.roundRect(-px, G.perchY, px * 2, 6.4, 3.2);
    ctx.lineWidth = 1.6; ctx.strokeStyle = C.line; ctx.stroke();
    const wg = ctx.createLinearGradient(0, G.perchY, 0, G.perchY + 6.4);
    wg.addColorStop(0, C.woodLight); wg.addColorStop(0.5, C.wood); wg.addColorStop(1, C.woodDark);
    ctx.fillStyle = wg; ctx.fill();
  }

  // door: 0 closed .. 1 wide open
  function drawFront(ctx, G, door) {
    const hw = G.W / 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // tray
    ctx.beginPath();
    ctx.roundRect(-hw - 7, -G.base, G.W + 14, G.base + 1, 4);
    ctx.lineWidth = 1.8; ctx.strokeStyle = C.line; ctx.stroke();
    const tg = ctx.createLinearGradient(0, -G.base, 0, 1);
    tg.addColorStop(0, C.trayLight); tg.addColorStop(0.35, C.tray); tg.addColorStop(1, C.trayDark);
    ctx.fillStyle = tg; ctx.fill();
    ctx.beginPath(); ctx.moveTo(-hw - 3, -G.base + 4.5); ctx.lineTo(hw + 3, -G.base + 4.5);
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(60,44,10,0.45)'; ctx.stroke();
    // the arched top, with its own bars
    for (let i = 1; i < 12; i++) {
      const x = -hw + (G.W / 12) * i;
      bar(ctx, x, -G.top, x, archY(G, x) + 1, 1.5, C.mid, C.light);
    }
    ctx.beginPath();
    ctx.moveTo(-hw, -G.top);
    ctx.ellipse(0, -G.top, hw, G.arch, 0, PI, PI * 2);
    ctx.lineWidth = 4.6; ctx.strokeStyle = C.line; ctx.stroke();
    ctx.lineWidth = 3; ctx.strokeStyle = C.mid; ctx.stroke();
    ctx.lineWidth = 1; ctx.strokeStyle = C.light; ctx.stroke();
    // carrying ring
    ctx.beginPath(); ctx.arc(0, -G.top - G.arch - 6.5, 5.6, 0, PI * 2);
    ctx.lineWidth = 4.2; ctx.strokeStyle = C.line; ctx.stroke();
    ctx.lineWidth = 2.6; ctx.strokeStyle = C.mid; ctx.stroke();
    ctx.lineWidth = 0.9; ctx.strokeStyle = C.light; ctx.stroke();
    // corner posts and the rail the doors hang under
    bar(ctx, -hw, -G.base, -hw, -G.top, 3, C.mid, C.light);
    bar(ctx, hw, -G.base, hw, -G.top, 3, C.mid, C.light);
    bar(ctx, -hw, -G.top, hw, -G.top, 3, C.mid, C.light);
    // the two doors, each hinged on its corner post
    const a = door * 1.95;                       // radians swung
    const sx = Math.cos(a);
    const shade = 1 - 0.28 * Math.abs(Math.sin(a));
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * hw, 0);
      ctx.transform(-side * sx, Math.sin(a) * 0.07, 0, 1, 0, 0);   // foreshorten as it swings out
      ctx.globalAlpha = shade < 1 ? 0.55 + 0.45 * shade : 1;
      const w = hw - 1.2;
      const y0 = -G.base - 1.5;
      const y1 = -G.top + 3.5;
      for (let i = 1; i <= 5; i++) {
        const x = (w / 6) * i;
        bar(ctx, x, y0, x, y1, 1.6, C.mid, C.light);
      }
      ctx.beginPath();
      ctx.rect(1.6, y1, w - 1.6, y0 - y1);
      ctx.lineWidth = 3.6; ctx.strokeStyle = C.line; ctx.stroke();
      ctx.lineWidth = 2.2; ctx.strokeStyle = C.mid; ctx.stroke();
      ctx.lineWidth = 0.8; ctx.strokeStyle = C.light; ctx.stroke();
      // latch
      ctx.beginPath(); ctx.arc(w - 1, (y0 + y1) / 2, 2.6, 0, PI * 2);
      ctx.fillStyle = C.light; ctx.fill();
      ctx.lineWidth = 1.2; ctx.strokeStyle = C.line; ctx.stroke();
      ctx.restore();
    }
  }

  K.Cage = { geom, drawBack, drawFront };
})();
