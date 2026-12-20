// ba8ba8an — the bird rig. Original vector drawings of parrots, drawn
// procedurally on a 2D canvas so every pose can be animated smoothly.
// One skeleton, five species (two of them come as two birds): each bird is a
// palette, a few proportions and its own markings.
//
// Coordinate system: origin = the point the feet grip, +x = facing direction,
// +y = down. A perched African grey is ~100 units tall.
(function () {
  'use strict';
  const K = (globalThis.K = globalThis.K || {});
  const PI = Math.PI;
  const OUT = 'rgba(34,36,42,0.92)';

  // ------------------------------------------------------------ palettes
  const GREY = {
    outline: OUT,
    body: '#8f949b', bodyLight: '#b1b5bb', bodyDark: '#737880',
    scallop: 'rgba(232,235,238,0.62)', scallopDark: 'rgba(70,74,82,0.20)',
    head: '#989da4', headScallop: 'rgba(232,235,238,0.62)', mask: '#f4f3ef', maskShade: '#dcdbd5',
    wing: '#777c85', wingDark: '#5b5f67', wingTip: '#3c3f45', wingEdge: 'rgba(214,218,223,0.62)', wingLine: 'rgba(205,209,214,0.5)',
    wingUnder: '#a3a7ae', wingUnderDark: '#868b93', wingUnderLine: 'rgba(60,64,72,0.35)', wingTopLine: 'rgba(205,209,214,0.42)',
    tail: '#dc2c20', tailDark: '#ab1c15', tailLight: '#f25a45', tailShaft: 'rgba(255,120,95,0.55)',
    beak: '#232428', beakLower: '#232428', beakHi: '#5d6068', cere: '#e2e0da', nostril: '#5a5552',
    iris: '#f7ecae', pupil: '#0f0f11', lid: '#e7e5df', eyeRing: null,
    foot: '#5c5f66', footDark: '#44474d', claw: '#26272b',
    thigh: '#8f949b', thighFar: '#737880', thighScallop: 'rgba(232,235,238,0.62)',
  };
  const QUAKER = {
    outline: OUT,
    body: '#6aa6d9', bodyLight: '#a3cbec', bodyDark: '#4d86bf',
    scallop: 'rgba(255,255,255,0.24)', scallopDark: 'rgba(30,60,110,0.14)',
    head: '#5f9dd4', headScallop: 'rgba(255,255,255,0.20)', mask: '#e6eaed', maskShade: '#c9d0d7', neckFront: '#d6dce1',
    wing: '#4f8fcb', wingDark: '#356fae', wingTip: '#274f85', wingEdge: 'rgba(205,228,247,0.55)', wingLine: 'rgba(190,218,243,0.5)',
    wingUnder: '#8fb9df', wingUnderDark: '#6d9cc9', wingUnderLine: 'rgba(30,60,110,0.3)', wingTopLine: 'rgba(190,218,243,0.42)',
    tail: '#4585c4', tailDark: '#2f67a8', tailLight: '#8fc0ea', tailShaft: 'rgba(190,220,245,0.6)',
    beak: '#e8c49c', beakLower: '#d6ad84', beakHi: '#fbe8d0', cere: '#ead8c4', nostril: '#9c7a5c',
    iris: '#3b2a22', pupil: '#0c0b0b', lid: '#cfd6dc', eyeRing: '#aeb7c0',
    foot: '#8b9098', footDark: '#6d727a', claw: '#3a3c41',
    thigh: '#a9cbe6', thighFar: '#7fa9cf', thighScallop: 'rgba(255,255,255,0.35)',
  };
  // four blue quakers: each a slightly different blue, so they can be told apart
  const QUAKER2 = Object.assign({}, QUAKER, {          // lighter, a touch turquoise
    body: '#6fb4dc', bodyLight: '#abd6ee', bodyDark: '#4f93c2', head: '#66acd8',
    wing: '#559ccd', wingDark: '#3a7cb2', wingTip: '#2a5b8a', wingUnder: '#96c4e2', wingUnderDark: '#74a8cc',
    tail: '#4a92c6', tailDark: '#3373ab', tailLight: '#97cbec', thigh: '#b0d4ea', thighFar: '#86b5d3',
  });
  const QUAKER3 = Object.assign({}, QUAKER, {          // deeper, toward cobalt
    body: '#5c94d4', bodyLight: '#93bdea', bodyDark: '#4176b9', head: '#528bcf',
    wing: '#437dc4', wingDark: '#2d60a6', wingTip: '#21457c', wingUnder: '#83acdb', wingUnderDark: '#628fc6',
    tail: '#3a75bd', tailDark: '#285aa0', tailLight: '#82b3e6', thigh: '#9fc2e6', thighFar: '#769fcf',
  });
  const QUAKER4 = Object.assign({}, QUAKER, {          // pale powder blue
    body: '#82b8e2', bodyLight: '#b9daf3', bodyDark: '#6199cc', head: '#78b0de',
    wing: '#68a3d6', wingDark: '#4b85bf', wingTip: '#35669b', wingUnder: '#a5cbe9', wingUnderDark: '#84b1d8',
    tail: '#5a98d0', tailDark: '#417bb6', tailLight: '#a5d0f0', thigh: '#bcdaf0', thighFar: '#93bcdc',
    mask: '#edf0f2', maskShade: '#d3d9df',
  });
  const RINGNECK = {
    outline: OUT,
    body: '#78bbec', bodyLight: '#abd9f8', bodyDark: '#559fd9',
    scallop: 'rgba(255,255,255,0.20)', scallopDark: 'rgba(20,70,130,0.10)',
    head: '#8ac8f3', headScallop: null,
    wing: '#5fa9e2', wingDark: '#4189cf', wingTip: '#2e6cae', wingEdge: 'rgba(220,240,255,0.5)', wingLine: 'rgba(205,232,252,0.5)',
    wingUnder: '#a2d0f2', wingUnderDark: '#7fb6e3', wingUnderLine: 'rgba(20,70,130,0.3)', wingTopLine: 'rgba(205,232,252,0.42)',
    tail: '#4a92d6', tailDark: '#3477bd', tailLight: '#a9d8f8', tailShaft: 'rgba(215,238,255,0.6)', tailTip: '#d4edff',
    beak: '#e24a3c', beakLower: '#2b2326', beakHi: '#f79a8a', beakTip: '#6e1c15', cere: '#b8d6ea', nostril: '#5b7d95',
    iris: '#f3f1e4', pupil: '#101012', lid: '#a8cfe9', eyeRing: '#e8a183',
    foot: '#9a9ca8', footDark: '#7c7e8a', claw: '#3a3c41',
    thigh: '#9fd0f4', thighFar: '#6fb0e2', thighScallop: 'rgba(255,255,255,0.3)',
  };
  const SENEGAL = {
    outline: OUT,
    body: '#45a04a', bodyLight: '#63ba5e', bodyDark: '#2f7f3a',
    scallop: 'rgba(200,240,170,0.24)', scallopDark: 'rgba(10,50,20,0.14)',
    head: '#62676e', headScallop: 'rgba(220,225,230,0.18)',
    wing: '#3c9644', wingDark: '#2d7a37', wingTip: '#25552c', wingEdge: 'rgba(190,235,170,0.45)', wingLine: 'rgba(180,230,165,0.42)',
    wingUnder: '#7cc474', wingUnderDark: '#57a257', wingUnderLine: 'rgba(10,50,20,0.3)', wingTopLine: 'rgba(180,230,165,0.4)', underCovert: '#f6c921',
    tail: '#3f7a3c', tailDark: '#2f5f31', tailLight: '#79b56a', tailShaft: 'rgba(170,220,150,0.5)',
    beak: '#2a2b2f', beakLower: '#2a2b2f', beakHi: '#62656d', cere: '#55585e', nostril: '#1c1c1f',
    iris: '#f7d531', pupil: '#0f0f11', lid: '#7d838a', eyeRing: '#34373c',
    foot: '#4c4e55', footDark: '#393b41', claw: '#1f2023',
    thigh: '#f0b822', thighFar: '#d59a1a', thighScallop: 'rgba(190,110,10,0.4)',
    vest: '#f8d02a', vestDeep: '#f08a1c',
  };
  const CONURE = {
    outline: OUT,
    body: '#86cf48', bodyLight: '#a9e06a', bodyDark: '#63b23c',
    scallop: 'rgba(235,255,190,0.30)', scallopDark: 'rgba(40,95,20,0.16)',
    head: '#c79d70', headScallop: 'rgba(250,232,200,0.20)', cheek: '#8fd648', ear: '#f4efe0', neckFront: '#f6dd6e',
    wing: '#7fcb45', wingDark: '#57ad3b', wingTip: '#3d8fd2', wingEdge: 'rgba(228,255,190,0.55)', wingLine: 'rgba(215,248,185,0.5)',
    wingUnder: '#c9e896', wingUnderDark: '#9fd070', wingUnderLine: 'rgba(40,95,20,0.28)', wingTopLine: 'rgba(215,248,185,0.42)', underCovert: '#f4e25e',
    tail: '#bb4a44', tailDark: '#983431', tailLight: '#e89484', tailShaft: 'rgba(250,200,185,0.6)', tailTip: '#f0b8a8',
    beak: '#ecd8bd', beakLower: '#dcc3a2', beakHi: '#fdf3e3', cere: '#f3e7d6', nostril: '#a8896a',
    iris: '#6d1f1f', pupil: '#190909', lid: '#f1ece2', eyeRing: '#fbfaf4',
    foot: '#e8aea6', footDark: '#cf928a', claw: '#8c6a62',
    thigh: '#f3d84c', thighFar: '#d9b93c', thighScallop: 'rgba(190,120,30,0.38)',
    breast: '#f8e06a', breastScallop: 'rgba(188,130,62,0.58)', side: '#ffe040', belly: '#ee4b2b', bellyGlow: '#f8973a',
  };

  // rows of little feather-edge arcs
  function scallops(ctx, x0, x1, y0, y1, r, col, lw, stepX, stepY) {
    ctx.lineWidth = lw || 1.05;
    ctx.strokeStyle = col;
    ctx.beginPath();
    let row = 0;
    for (let y = y0; y <= y1; y += stepY || r * 1.42, row++) {
      for (let x = x0 + (row % 2 ? (stepX || r * 1.72) / 2 : 0); x <= x1; x += stepX || r * 1.72) {
        ctx.moveTo(x + r * Math.cos(0.14 * PI), y + r * Math.sin(0.14 * PI));
        ctx.arc(x, y, r, 0.14 * PI, 0.86 * PI);
      }
    }
    ctx.stroke();
  }

  // ------------------------------------------------------------ markings (body and head local frames)
  // ring: 0 = none, 1 = a grown male's full black ring and chin
  function ringneckHead(ctx, ring) {
    // the thin line from nostril to eye
    ctx.beginPath();
    ctx.moveTo(15.6, -7.4);
    ctx.lineTo(11.4, -5.3);
    ctx.lineWidth = 0.8 + 0.3 * ring;
    ctx.strokeStyle = ring > 0 ? '#1b2a3a' : 'rgba(27,42,58,0.7)';
    ctx.stroke();
    if (ring <= 0) {
      // only the faintest paler band where a ring would be
      ctx.beginPath();
      ctx.moveTo(13, 11.6);
      ctx.bezierCurveTo(8, 16.6, 0, 18.4, -8, 15.6);
      ctx.bezierCurveTo(-13.5, 13.5, -16.8, 8.6, -18.4, 2.8);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = 'rgba(214,240,255,0.30)';
      ctx.stroke();
      return;
    }
    // pale collar on the nape, then the black ring in front of it
    ctx.beginPath();
    ctx.moveTo(-2, 19.4);
    ctx.bezierCurveTo(-10, 18.2, -16, 13.2, -19.6, 5.5);
    ctx.lineWidth = 0.9 + 1.7 * ring;
    ctx.strokeStyle = `rgba(243,251,255,${(0.35 + 0.65 * ring).toFixed(2)})`;
    ctx.stroke();
    const dark = `rgba(22,24,29,${(0.5 + 0.5 * ring).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(14.5, 10.2);
    ctx.bezierCurveTo(9, 16.4, 0, 18.2, -8, 15.4);
    ctx.bezierCurveTo(-13.5, 13.3, -16.8, 8.4, -18.4, 2.6);
    ctx.lineWidth = 0.75 + 2.15 * ring;
    ctx.strokeStyle = dark;
    ctx.stroke();
    // the chin patch the ring grows out of
    ctx.beginPath();
    ctx.ellipse(11.9, 11.6, 1.6 + 3.2 * ring, 0.9 + 2.2 * ring, -0.55, 0, PI * 2);
    ctx.fillStyle = dark;
    ctx.fill();
  }
  const MARKS = {
    grey: {
      head(ctx, P) {
        ctx.beginPath();
        ctx.moveTo(18.2, -9.5);
        ctx.bezierCurveTo(12, -14.5, 1.5, -12.5, -0.5, -3.5);
        ctx.bezierCurveTo(-1.8, 4.5, 4, 11, 11, 11.5);
        ctx.bezierCurveTo(15, 11.6, 19, 9, 20, 4);
        ctx.closePath();
        const mg = ctx.createLinearGradient(0, -12, 4, 12);
        mg.addColorStop(0, P.mask);
        mg.addColorStop(1, P.maskShade);
        ctx.fillStyle = mg;
        ctx.fill();
      },
    },
    quaker: {
      body(ctx, P) {
        // pale grey breast, barred with darker feather edges
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(22, -15, 21, 29, -0.2, 0, PI * 2);
        ctx.clip();
        const g = ctx.createLinearGradient(6, -30, 24, 12);
        g.addColorStop(0, P.mask);
        g.addColorStop(1, P.maskShade);
        ctx.fillStyle = g;
        ctx.fillRect(-32, -40, 64, 82);
        scallops(ctx, -4, 30, -30, 14, 4.3, 'rgba(96,108,122,0.50)', 1.15, 7.4, 5.6);
        ctx.restore();
      },
      head(ctx, P) {
        // grey-white forehead, face and throat
        ctx.beginPath();
        ctx.moveTo(3, -24);
        ctx.bezierCurveTo(-3, -14, -4, -4, -8, 5);
        ctx.bezierCurveTo(-11, 11, -12, 17, -10, 24);
        ctx.lineTo(26, 24);
        ctx.lineTo(26, -24);
        ctx.closePath();
        const g = ctx.createLinearGradient(4, -18, 2, 18);
        g.addColorStop(0, P.mask);
        g.addColorStop(1, P.maskShade);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.save();
        ctx.clip();
        scallops(ctx, -12, 14, 9, 20, 3.1, 'rgba(96,108,122,0.42)', 0.95, 5.4, 4.3);
        ctx.restore();
      },
    },
    ringneck: { head(ctx) { ringneckHead(ctx, 0.42); } },      // a young male: his ring is only just coming in
    ringneck2: { head(ctx) { ringneckHead(ctx, 0); } },        // no ring at all
    senegal: {
      body(ctx, P) {
        // the yellow-to-orange "vest" on the belly
        ctx.beginPath();
        ctx.moveTo(32, -12);
        ctx.bezierCurveTo(15, -5, 3, 7, -7, 19);
        ctx.bezierCurveTo(-13, 26, -19, 29, -27, 29);
        ctx.lineTo(-27, 42);
        ctx.lineTo(32, 42);
        ctx.closePath();
        const g = ctx.createLinearGradient(22, -6, 0, 34);
        g.addColorStop(0, P.vest);
        g.addColorStop(1, P.vestDeep);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.save();
        ctx.clip();
        scallops(ctx, -24, 30, -2, 34, 4.3, 'rgba(200,110,10,0.30)', 1.05, 7.4, 6.1);
        ctx.restore();
      },
      head(ctx) {
        const g = ctx.createRadialGradient(3, 5, 1, 3, 5, 14);
        g.addColorStop(0, 'rgba(255,255,255,0.16)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(-23, -24, 46, 48);
      },
    },
    conure: {
      body(ctx, P) {
        // bright yellow sides and belly
        ctx.beginPath();
        ctx.moveTo(32, -8);
        ctx.bezierCurveTo(16, -3, 3, 8, -7, 19);
        ctx.bezierCurveTo(-13, 26, -19, 29, -27, 29);
        ctx.lineTo(-27, 42);
        ctx.lineTo(32, 42);
        ctx.closePath();
        ctx.fillStyle = P.side;
        ctx.fill();
        // the "pineapple" breast: yellow, every feather edged in tan
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(22, -17, 20, 26, -0.2, 0, PI * 2);
        ctx.clip();
        const bg = ctx.createLinearGradient(8, -34, 22, 8);
        bg.addColorStop(0, '#f0d27a');
        bg.addColorStop(0.5, P.breast);
        bg.addColorStop(1, P.side);
        ctx.fillStyle = bg;
        ctx.fillRect(-32, -44, 64, 84);
        scallops(ctx, -4, 30, -32, 2, 4.2, P.breastScallop, 1.2, 7.2, 5.4);
        ctx.restore();
        // the red belly, glowing out into orange
        const g = ctx.createRadialGradient(15, 13, 1, 13, 14, 17);
        g.addColorStop(0, P.belly);
        g.addColorStop(0.42, P.belly);
        g.addColorStop(0.72, P.bellyGlow);
        g.addColorStop(1, 'rgba(248,151,58,0)');
        ctx.fillStyle = g;
        ctx.fillRect(-8, -6, 40, 44);
      },
      head(ctx, P) {
        // darker cap
        let g = ctx.createLinearGradient(0, -22, 0, -5);
        g.addColorStop(0, 'rgba(120,80,46,0.55)');
        g.addColorStop(1, 'rgba(120,80,46,0)');
        ctx.fillStyle = g;
        ctx.fillRect(-23, -24, 46, 20);
        // a warm orange brow over the beak
        g = ctx.createRadialGradient(15.5, -10, 0.5, 15.5, -10, 8.5);
        g.addColorStop(0, 'rgba(228,112,48,0.9)');
        g.addColorStop(1, 'rgba(228,112,48,0)');
        ctx.fillStyle = g;
        ctx.fillRect(5, -20, 18, 20);
        // yellow throat coming up from the breast
        g = ctx.createLinearGradient(6, 6, 4, 20);
        g.addColorStop(0, 'rgba(246,221,110,0)');
        g.addColorStop(1, P.neckFront);
        ctx.fillStyle = g;
        ctx.fillRect(-6, 6, 30, 18);
        // the green cheek, below and behind the eye
        g = ctx.createRadialGradient(2.2, 6.6, 1.5, 2.2, 6.6, 10);
        g.addColorStop(0, P.cheek);
        g.addColorStop(0.6, P.cheek);
        g.addColorStop(1, 'rgba(143,214,72,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(2.2, 6.6, 10.5, 8.2, 0.2, 0, PI * 2);
        ctx.fill();
        // pale ear patch behind it
        g = ctx.createRadialGradient(-8, 3.4, 0.5, -8, 3.4, 4.8);
        g.addColorStop(0, 'rgba(244,239,224,0.95)');
        g.addColorStop(0.55, 'rgba(244,239,224,0.75)');
        g.addColorStop(1, 'rgba(244,239,224,0)');
        ctx.fillStyle = g;
        ctx.fillRect(-14, -3, 12, 12);
      },
    },
  };

  // ------------------------------------------------------------ the birds
  // kind: the species (the quakers and the ringnecks come more than once).
  // scale: size next to the grey. tailDrop: how far the tail hangs below the feet (own units).
  const QK = { kind: 'quaker', label: 'Blue quaker', beakK: 0.76, neckK: 1, eyeR: 4.6, ringW: 0.9 };
  const SPECIES = {
    grey: { id: 'grey', label: 'African grey', scale: 1, pal: GREY, bodyW: 1, bodyH: 1, headK: 1, beakK: 1, neckK: 1, eyeR: 4.7, ringW: 0,
      tail: { kind: 'fan', len: 35, w: 8.8 }, tailDrop: 40 },
    quaker: Object.assign({ id: 'quaker', scale: 0.8, pal: QUAKER, bodyW: 0.97, bodyH: 0.97, headK: 1.07,
      tail: { kind: 'long', len: 60, w: 7.2, n: 3 }, tailDrop: 62 }, QK),
    quaker2: Object.assign({ id: 'quaker2', scale: 0.78, pal: QUAKER2, bodyW: 0.99, bodyH: 0.97, headK: 1.08,
      tail: { kind: 'long', len: 58, w: 7.2, n: 3 }, tailDrop: 60 }, QK),
    quaker3: Object.assign({ id: 'quaker3', scale: 0.81, pal: QUAKER3, bodyW: 0.96, bodyH: 0.98, headK: 1.06,
      tail: { kind: 'long', len: 61, w: 7.2, n: 3 }, tailDrop: 63 }, QK),
    quaker4: Object.assign({ id: 'quaker4', scale: 0.76, pal: QUAKER4, bodyW: 0.98, bodyH: 0.96, headK: 1.09,
      tail: { kind: 'long', len: 56, w: 7.2, n: 3 }, tailDrop: 58 }, QK),
    ringneck: { id: 'ringneck', label: 'Blue ringneck', scale: 0.84, pal: RINGNECK, bodyW: 0.9, bodyH: 1, headK: 0.94, beakK: 0.82, neckK: 0.93, eyeR: 4.5, ringW: 1,
      tail: { kind: 'long', len: 86, w: 6.2, n: 3 }, tailDrop: 86 },
    // the baby: no ring yet, a shorter tail, and the pale underside of the tail showing
    ringneck2: { id: 'ringneck2', kind: 'ringneck', label: 'Baby blue ringneck', scale: 0.8, pal: RINGNECK, bodyW: 0.92, bodyH: 0.99, headK: 0.97, beakK: 0.8, neckK: 0.93, eyeR: 4.6, ringW: 1,
      tail: { kind: 'long', len: 74, w: 6.4, n: 3, under: '#fbfdff', underBase: '#cfe7f8' }, tailDrop: 74 },
    senegal: { id: 'senegal', label: 'Senegal parrot', scale: 0.74, pal: SENEGAL, bodyW: 1.04, bodyH: 0.96, headK: 1.12, beakK: 0.93, neckK: 1.04, eyeR: 4.9, ringW: 0.9,
      tail: { kind: 'fan', len: 28, w: 9.2 }, tailDrop: 34 },
    conure: { id: 'conure', label: 'Pineapple conure', scale: 0.7, pal: CONURE, bodyW: 0.93, bodyH: 0.98, headK: 1.1, beakK: 0.7, neckK: 0.97, eyeR: 3.9, ringW: 1.9,
      tail: { kind: 'long', len: 64, w: 6.4, n: 3 }, tailDrop: 66 },
  };
  for (const id in SPECIES) {
    const sp = SPECIES[id];
    sp.kind = sp.kind || id;
    sp.marks = MARKS[id] || MARKS[sp.kind] || {};
  }

  function defaults() {
    return {
      facing: 1,      // 1 = looking right, -1 = looking left
      bodyTilt: 0,    // radians, + leans forward (he tips at the hips)
      squash: 0,      // -1 stretched tall .. 1 crouched
      fluff: 0,       // 0..1 feathers puffed
      sway: 0,        // -1..1 sideways body shift (walking / dancing)
      breathe: 0,     // -1..1
      neck: 0,        // 0..1 neck stretched (alert)
      headRot: 0,     // radians, + nods down
      headDX: 0,
      headDY: 0,
      lookX: 0,       // -1..1 pupil offset
      lookY: 0,
      blink: 0,       // 0 open .. 1 closed
      happy: 0,       // 0..1 closed-eye smile
      pupil: 1,       // pupil scale ("pinning" when excited)
      beakOpen: 0,    // 0..1
      crest: 0,       // 0..1 nape feathers raised
      wingOpen: 0,    // 0 folded .. 1 spread
      wingAngle: 0.6, // -1 fully down .. 1 fully up (when spread)
      wingPitch: 0,   // radians: spread wings lifted up over the back (the both-wings stretch)
      sideStretch: 0, // 0..1 one wing fanned down and back with the leg of that side stretched out behind (<0: the far side)
      tailAngle: 0,   // radians
      tailFan: 0,     // 0..1
      nearFoot: 0,    // 0..1 foot raised off the perch
      farFoot: 0,
      nfX: 0,         // where each foot stands, in units from its usual spot (set by the gait)
      nfY: 0,         //   ... and how high it is lifted mid-step
      ffX: 0,
      ffY: 0,
      reach: 0,       // 0..1 near foot raised toward `reachTo`
      reachTo: 'chest', // 'chest' | 'head'
      flight: 0,      // 0 perched .. 1 flying posture
      grip: 0,        // 0..1 raised feet hold on to an upright bar in front of him (climbing)
      dangle: 0,      // 0..1 legs hanging loose (carried)
      legSwing: 0,    // -1..1 hanging legs swing back / forward
      item: null,     // 'seed' | 'peanut' | 'berry' | 'cursor' | 'note'
      itemAt: 'beak', // 'beak' | 'foot'
      itemBite: 0,    // 0..1 how much of the item is eaten
    };
  }

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  // ---------- shape paths (all in their own local frames) ----------

  function bodyPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(0, -33);
    ctx.bezierCurveTo(16, -33, 25.5, -15, 24.5, 3);
    ctx.bezierCurveTo(23.5, 20, 12, 32, -2, 33);
    ctx.bezierCurveTo(-10, 34, -17, 30, -20, 24);
    ctx.bezierCurveTo(-25.5, 10, -24.5, -15, -14, -27);
    ctx.bezierCurveTo(-10, -31, -5, -33, 0, -33);
    ctx.closePath();
  }

  function headPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(-18.5, 2);
    ctx.bezierCurveTo(-19.5, -12, -9, -20.5, 2, -20.5);
    ctx.bezierCurveTo(11, -20.5, 17, -14, 18.5, -6);
    ctx.bezierCurveTo(19.5, 1, 18, 8, 13, 13);
    ctx.bezierCurveTo(8, 18, -2, 20, -9, 17);
    ctx.bezierCurveTo(-15, 14, -18, 8, -18.5, 2);
    ctx.closePath();
  }

  function foldedWingPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(5, -25);
    ctx.bezierCurveTo(13, -12, 10, 8, -1, 20);
    ctx.bezierCurveTo(-7, 27, -15, 33, -24, 39);
    ctx.bezierCurveTo(-24, 25, -25.5, 3, -20, -12);
    ctx.bezierCurveTo(-16, -22, -6, -28, 5, -25);
    ctx.closePath();
  }

  const WING_TIPS = [
    [-70, -1], [-68, 10], [-61, 18], [-52, 23.5], [-42, 27],
    [-32, 29], [-22, 29.5], [-12, 28], [-2, 23],
  ];

  // The flight feathers of the stretched wing, from the innermost secondary out
  // to the leading primary. at: where it is rooted along the arm (0 shoulder,
  // 1 wrist, 2 tip of the hand); ang: where it points when the wing is spread,
  // in degrees from "forward" round through "down"; shut: the same when the
  // wing is closed; cov: how much of it the coverts hide.
  const STRETCH_WING = (() => {
    const out = [];
    const secL = [31, 34.5, 38, 41, 44, 46.5, 48.5];
    secL.forEach((len, i) => {
      const t = i / (secL.length - 1);
      out.push({ prim: false, at: 0.15 + 0.8 * t, ang: 163 - 34 * t, shut: 122 - 8 * t, len, w: 9.4, cov: 0.37 - 0.05 * t });
    });
    const priL = [50.5, 52.5, 54, 55, 55.5, 55, 53.5, 50];
    priL.forEach((len, i) => {
      const t = i / (priL.length - 1);
      out.push({ prim: true, at: 1 + t, ang: 125 - 32 * t, shut: 113 - 5 * t, len, w: 7, cov: 0.29 - 0.06 * t });
    });
    return out;
  })();

  function openWingPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(3, -6);
    ctx.bezierCurveTo(-16, -14, -47, -16, -70, -1);
    for (let i = 1; i < WING_TIPS.length; i++) {
      const a = WING_TIPS[i - 1];
      const b = WING_TIPS[i];
      const mx = (a[0] + b[0]) / 2;
      const my = (a[1] + b[1]) / 2;
      // pull the control point toward the wing root for a notch between feathers
      const cx = mx + (-18 - mx) * 0.10;
      const cy = my + (2 - my) * 0.22;
      ctx.quadraticCurveTo(cx, cy, b[0], b[1]);
    }
    ctx.lineTo(5, 11);
    ctx.closePath();
  }

  // ---------- sprites ----------
  // The feathered parts never change shape, only position, so each is painted
  // once into its own little bitmap and then stamped every frame. That keeps a
  // frame down to a few dozen cheap operations instead of several hundred.
  function makeSprite(x0, y0, x1, y1, scale, paint) {
    const c = document.createElement('canvas');
    c.width = Math.ceil((x1 - x0) * scale);
    c.height = Math.ceil((y1 - y0) * scale);
    const g = c.getContext('2d');
    g.scale(scale, scale);
    g.translate(-x0, -y0);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    paint(g);
    return { c, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  const blit = (ctx, sp) => ctx.drawImage(sp.c, sp.x, sp.y, sp.w, sp.h);
  // ---------- treats and held things ----------

  function drawItem(ctx, kind, bite) {
    bite = bite || 0;
    ctx.save();
    ctx.lineJoin = 'round';
    if (kind === 'seed') {
      ctx.rotate(-0.5);
      ctx.beginPath();
      ctx.moveTo(0, -6.5);
      ctx.bezierCurveTo(4.6, -3, 4.2, 4, 0, 6.5);
      ctx.bezierCurveTo(-4.2, 4, -4.6, -3, 0, -6.5);
      ctx.closePath();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = 'rgba(25,25,28,0.9)';
      ctx.stroke();
      ctx.fillStyle = '#3a3a3e';
      ctx.fill();
      ctx.strokeStyle = '#e9e6dc';
      ctx.lineWidth = 0.9;
      for (const dx of [-1.7, 0, 1.7]) {
        ctx.beginPath();
        ctx.moveTo(dx * 0.4, -5);
        ctx.quadraticCurveTo(dx * 1.5, 0, dx * 0.4, 5);
        ctx.stroke();
      }
    } else if (kind === 'peanut') {
      ctx.rotate(0.5);
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.bezierCurveTo(-8, -6, -1.5, -6, 0, -3.2);
      ctx.bezierCurveTo(1.5, -6, 8, -6, 8, 0);
      ctx.bezierCurveTo(8, 6, 1.5, 6, 0, 3.2);
      ctx.bezierCurveTo(-1.5, 6, -8, 6, -8, 0);
      ctx.closePath();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = 'rgba(92,62,26,0.95)';
      ctx.stroke();
      ctx.fillStyle = '#d9b071';
      ctx.fill();
      ctx.strokeStyle = 'rgba(140,98,44,0.7)';
      ctx.lineWidth = 0.7;
      for (const x of [-5.5, -3.5, 3.5, 5.5]) {
        ctx.beginPath();
        ctx.moveTo(x, -3.4);
        ctx.lineTo(x, 3.4);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-6.5, 0);
      ctx.lineTo(6.5, 0);
      ctx.stroke();
    } else if (kind === 'berry') {
      ctx.beginPath();
      ctx.arc(0, 0, 5.6, 0, PI * 2);
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = 'rgba(40,28,80,0.95)';
      ctx.stroke();
      const g = ctx.createRadialGradient(-1.8, -2, 0.5, 0, 0, 6);
      g.addColorStop(0, '#8c79e6');
      g.addColorStop(1, '#4a3aa8');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.fillStyle = '#2f2470';
      ctx.beginPath();
      ctx.moveTo(-1.6, -4.4);
      ctx.lineTo(0, -2.9);
      ctx.lineTo(1.6, -4.4);
      ctx.lineTo(0.9, -5.4);
      ctx.lineTo(-0.9, -5.4);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'cursor') {
      // a little stolen mouse pointer
      ctx.rotate(0.35);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 15);
      ctx.lineTo(3.6, 11.6);
      ctx.lineTo(6, 17);
      ctx.lineTo(8.2, 16);
      ctx.lineTo(5.9, 10.8);
      ctx.lineTo(10.6, 10.6);
      ctx.closePath();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#111';
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fill();
    } else if (kind === 'note') {
      ctx.rotate(-0.12);
      ctx.beginPath();
      ctx.rect(-7, -5, 14, 10);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(90,80,40,0.9)';
      ctx.stroke();
      ctx.fillStyle = '#fff6c9';
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,80,40,0.55)';
      ctx.lineWidth = 0.8;
      for (const y of [-2, 0.5, 3]) {
        ctx.beginPath();
        ctx.moveTo(-4.5, y);
        ctx.lineTo(4.5, y);
        ctx.stroke();
      }
    }
    if (bite > 0.02) {
      // nibble marks: punch round holes out of the item
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      const n = Math.ceil(bite * 4);
      for (let i = 0; i < n; i++) {
        ctx.beginPath();
        ctx.arc(5 - i * 3.2, -5 + i * 1.4, 3.3 + bite * 1.5, 0, PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }


  class Rig {
    constructor(sp) {
      this.sp = sp;
      this.P = sp.pal;
      this.spr = null;
      this.sprScale = 0;
      this.want = 3;
    }
    // tell the rig how many screen pixels one bird unit is, so sprites stay crisp
    setScale(pxPerUnit) {
      this.want = Math.max(1.5, Math.min(12, Math.ceil(pxPerUnit * 2 * 4) / 4));
    }
    sprites() {
      if (this.spr && this.sprScale === this.want) return this.spr;
      const k = this.want;
      this.sprScale = k;
      this.spr = {
        body: makeSprite(-30, -38, 30, 39, k, (g) => this.paintBody(g)),
        headBase: makeSprite(-23, -24, 23, 24, k, (g) => this.paintHeadBase(g)),
        headDetail: makeSprite(-23, -24, 23, 24, k, (g) => this.paintHeadDetail(g)),
        wingFolded: makeSprite(-31, -32, 17, 45, k, (g) => this.paintFoldedWing(g)),
        wingUpper: makeSprite(-75, -20, 9, 34, k, (g) => this.paintOpenWing(g, false)),
        wingUnder: makeSprite(-75, -20, 9, 34, k, (g) => this.paintOpenWing(g, true)),
        beakUpper: makeSprite(11, -16, 34, 15, k, (g) => this.paintBeakUpper(g)),
        beakLower: makeSprite(-4, -2, 12, 12, k, (g) => this.paintBeakLower(g)),
      };
      return this.spr;
    }

    paintBody(ctx) {
      const P = this.P;
      bodyPath(ctx);
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = P.outline;
      ctx.stroke();
      const bg = ctx.createLinearGradient(-24, -10, 25, 12);
      bg.addColorStop(0, P.bodyDark);
      bg.addColorStop(0.45, P.body);
      bg.addColorStop(1, P.bodyLight);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.save();
      bodyPath(ctx);
      ctx.clip();
      ctx.lineWidth = 1.05;
      for (const [dy, col] of [[0.9, P.scallopDark], [0, P.scallop]]) {
        ctx.beginPath();
        for (let row = 0; row < 11; row++) {
          const y = -28 + row * 6.1 + dy;
          for (let i = -4; i <= 4; i++) {
            const x = i * 7.4 + (row % 2 ? 3.7 : 0);
            ctx.moveTo(x + 4.3 * Math.cos(0.14 * PI), y + 4.3 * Math.sin(0.14 * PI));
            ctx.arc(x, y, 4.3, 0.14 * PI, 0.86 * PI);
          }
        }
        ctx.strokeStyle = col;
        ctx.stroke();
      }
      if (this.sp.marks.body) this.sp.marks.body(ctx, P);
      ctx.restore();
    }
    paintHeadBase(ctx) {
      headPath(ctx);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = this.P.outline;
      ctx.stroke();
      ctx.fillStyle = this.P.head;
      ctx.fill();
    }
    paintHeadDetail(ctx) {
      const P = this.P;
      headPath(ctx);
      ctx.clip();
      const hg = ctx.createRadialGradient(4, -12, 2, 2, -6, 22);
      hg.addColorStop(0, 'rgba(255,255,255,0.20)');
      hg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hg;
      ctx.fillRect(-22, -24, 46, 48);
      if (P.headScallop) {
        ctx.lineWidth = 0.95;
        ctx.strokeStyle = P.headScallop;
        ctx.beginPath();
        for (let row = 0; row < 9; row++) {
          const y = -19 + row * 4.5;
          for (let i = -5; i <= 2; i++) {
            const x = i * 5 + (row % 2 ? 2.5 : 0);
            ctx.moveTo(x + 2.9 * Math.cos(0.16 * PI), y + 2.9 * Math.sin(0.16 * PI));
            ctx.arc(x, y, 2.9, 0.16 * PI, 0.84 * PI);
          }
        }
        ctx.stroke();
      }
      if (this.sp.marks.head) this.sp.marks.head(ctx, P);
    }
    paintBeakLower(ctx) {
      const P = this.P;
      ctx.beginPath();
      ctx.moveTo(-1.5, 0.2);
      ctx.lineTo(8.6, 1.3);
      ctx.quadraticCurveTo(9.2, 6.6, 4.3, 9.2);
      ctx.quadraticCurveTo(0.2, 9.4, -1.8, 5.4);
      ctx.closePath();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = P.outline;
      ctx.stroke();
      ctx.fillStyle = P.beakLower;
      ctx.fill();
    }
    paintBeakUpper(ctx) {
      const P = this.P;
      const shape = () => {
        ctx.beginPath();
        ctx.moveTo(14.4, -11);
        ctx.bezierCurveTo(24, -13.5, 32, -5, 29.4, 6.6);
        ctx.quadraticCurveTo(28.6, 10.6, 26.2, 11.6);
        ctx.bezierCurveTo(26.2, 6.6, 22.4, 3.8, 14.6, 3.8);
        ctx.closePath();
      };
      shape();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = P.outline;
      ctx.stroke();
      ctx.fillStyle = P.beak;
      ctx.fill();
      if (P.beakTip) {
        ctx.save();
        shape();
        ctx.clip();
        const g = ctx.createRadialGradient(27.6, 9.5, 0.5, 27.6, 9.5, 8.5);
        g.addColorStop(0, P.beakTip);
        g.addColorStop(0.45, P.beakTip);
        g.addColorStop(1, 'rgba(110,28,21,0)');
        ctx.fillStyle = g;
        ctx.fillRect(14, -2, 20, 16);
        ctx.restore();
      }
      ctx.beginPath();
      ctx.moveTo(18.5, -8.6);
      ctx.bezierCurveTo(23.5, -9.6, 28, -5, 27.4, 1.6);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = P.beakHi;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(16.2, -9.3, 2.5, 2.1, -0.3, 0, PI * 2);
      ctx.fillStyle = P.cere;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(16.8, -9.2, 0.75, 0, PI * 2);
      ctx.fillStyle = P.nostril;
      ctx.fill();
    }

    // ---------- tail ----------
    drawTail(ctx, p) {
      const P = this.P;
      const T = this.sp.tail;
      ctx.save();
      ctx.translate(-13, 21);
      if (T.kind === 'fan') {
        // short and rounded
        ctx.rotate(1.78 + p.tailAngle);
        const spread = 0.085 + 0.15 * p.tailFan;
        for (const i of [-2, 2, -1, 1, 0]) {
          const len = T.len - Math.abs(i) * 2.2;
          const w = T.w;
          ctx.save();
          ctx.rotate(i * spread);
          ctx.beginPath();
          ctx.moveTo(0, -w / 2);
          ctx.lineTo(len - w * 0.55, -w / 2);
          ctx.quadraticCurveTo(len + 1.5, -w / 2, len + 1.5, 0);
          ctx.quadraticCurveTo(len + 1.5, w / 2, len - w * 0.55, w / 2);
          ctx.lineTo(0, w / 2);
          ctx.closePath();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = P.outline;
          ctx.stroke();
          ctx.fillStyle = Math.abs(i) === 1 ? P.tailDark : P.tail;
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(6, -0.4);
          ctx.lineTo(len - 3, -0.4);
          ctx.lineWidth = 1;
          ctx.strokeStyle = i === 0 ? P.tailLight : P.tailShaft;
          ctx.stroke();
          ctx.restore();
        }
      } else {
        // long and pointed: the middle feathers are the longest
        ctx.rotate(1.74 + p.tailAngle);
        const spread = 0.05 + 0.11 * p.tailFan;
        for (let i = T.n; i >= 0; i--) {
          for (const sg of (i ? [-1, 1] : [1])) {
            // sg -1 is the under side of the tail (toward the belly)
            const pale = T.under && sg < 0;
            const len = T.len * (1 - i * 0.21) * (pale ? 1.06 : 1);
            const w = T.w * (1 - i * 0.03);
            ctx.save();
            ctx.rotate(sg * i * spread * (pale ? 1.7 : 1));
            ctx.beginPath();
            ctx.moveTo(0, -w / 2);
            ctx.lineTo(len * 0.5, -w / 2);
            ctx.quadraticCurveTo(len * 0.88, -w * 0.42, len, 0);
            ctx.quadraticCurveTo(len * 0.88, w * 0.42, len * 0.5, w / 2);
            ctx.lineTo(0, w / 2);
            ctx.closePath();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = P.outline;
            ctx.stroke();
            const col = i % 2 ? P.tailDark : P.tail;
            if (pale) {
              const g = ctx.createLinearGradient(0, 0, len, 0);
              g.addColorStop(0, T.underBase || col);
              g.addColorStop(0.45, T.under);
              g.addColorStop(1, T.under);
              ctx.fillStyle = g;
            } else if (P.tailTip) {
              const g = ctx.createLinearGradient(0, 0, len, 0);
              g.addColorStop(0, col);
              g.addColorStop(0.66, col);
              g.addColorStop(1, P.tailTip);
              ctx.fillStyle = g;
            } else ctx.fillStyle = col;
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(5, -0.3);
            ctx.lineTo(len - 5, -0.3);
            ctx.lineWidth = 0.9;
            ctx.strokeStyle = pale ? 'rgba(120,165,205,0.55)' : i === 0 ? P.tailLight : P.tailShaft;
            ctx.stroke();
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }

    // ---------- wings ----------
    paintOpenWing(ctx, under) {
      const P = this.P;
      openWingPath(ctx);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = P.outline;
      ctx.stroke();
      // the upper surface is darker; the underside is paler
      const g = ctx.createLinearGradient(0, 0, -70, 0);
      if (under) {
        g.addColorStop(0, P.wingUnder);
        g.addColorStop(0.6, P.wingUnderDark);
        g.addColorStop(1, P.wingDark);
      } else {
        g.addColorStop(0, P.wingDark);
        g.addColorStop(0.55, P.wingDark);
        g.addColorStop(1, P.wingTip);
      }
      ctx.fillStyle = g;
      ctx.fill();
      ctx.save();
      openWingPath(ctx);
      ctx.clip();
      // covert band along the leading edge
      ctx.beginPath();
      ctx.moveTo(3, -6);
      ctx.bezierCurveTo(-16, -14, -47, -16, -70, -1);
      ctx.lineTo(-60, 5);
      ctx.bezierCurveTo(-42, -2, -18, 1, 5, 10);
      ctx.closePath();
      ctx.fillStyle = under ? (P.underCovert || P.bodyLight) : P.wing;
      ctx.fill();
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = P.wingEdge;
      for (let i = 0; i < 9; i++) {
        const x = -4 - i * 6.6;
        ctx.beginPath();
        ctx.arc(x, -5 + (i % 2) * 2.2, 3.4, 0.2 * PI, 0.8 * PI);
        ctx.stroke();
      }
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = under ? P.wingUnderLine : P.wingTopLine;
      for (let i = 1; i < WING_TIPS.length; i++) {
        const a0 = WING_TIPS[i - 1];
        const b0 = WING_TIPS[i];
        const nx = (a0[0] + b0[0]) / 2 + (-18 - (a0[0] + b0[0]) / 2) * 0.10;
        const ny = (a0[1] + b0[1]) / 2 + (2 - (a0[1] + b0[1]) / 2) * 0.22;
        const t = i / (WING_TIPS.length - 1);
        const sx = lerp(-60, 2, t);
        const sy = lerp(4, 9, t) - Math.sin(t * PI) * 5;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo((sx + nx) / 2 + 2, (sy + ny) / 2, nx, ny);
        ctx.stroke();
      }
      ctx.restore();
    }
    drawOpenWing(ctx, p, near) {
      const open = clamp(p.wingOpen, 0, 1);
      if (open < 0.04) return;
      const a = clamp(p.wingAngle + (near ? 0 : -0.10), -1, 1);
      const sign = a < 0 ? -1 : 1;
      const mag = Math.max(0.16, Math.abs(a));
      ctx.save();
      ctx.translate(near ? 2 : -1, near ? -20 : -21);
      ctx.rotate(0.10 - 0.22 * a + p.wingPitch * (near ? 1 : 1.2));
      const sc = 0.42 + 0.58 * open;
      ctx.scale(sign * mag * sc, sc);
      const under = near ? sign < 0 : sign > 0;
      const S = this.sprites();
      blit(ctx, under ? S.wingUnder : S.wingUpper);
      ctx.restore();
    }
    // One wing fanned out down and back (the wing-and-leg stretch). The arm
    // unfolds from the shoulder and every flight feather is drawn: the long
    // primaries point down past the feet, the secondaries sweep back along the
    // body, and the coverts lie over their roots in rows.
    drawStretchWing(ctx, s, near) {
      const P = this.P;
      const e = smooth((s - 0.08) / 0.92);
      const under = !near;                      // the far wing shows us its inner face
      const rad = PI / 180;
      const turn = near ? 0 : 6;                // the far wing is held a little further back so it shows past the body
      const armA = lerp(100, 99 + turn, e) * rad;
      const armL = lerp(10, 13.5, e);
      const handA = lerp(108, 97 + turn, e) * rad;
      const handL = lerp(5, 6.5, e);
      const wr = { x: Math.cos(armA) * armL, y: Math.sin(armA) * armL };
      const hd = { x: wr.x + Math.cos(handA) * handL, y: wr.y + Math.sin(handA) * handL };
      const grow = lerp(0.74, 1, e);
      const fs = STRETCH_WING.map((f) => {
        const base = f.at <= 1
          ? { x: wr.x * f.at, y: wr.y * f.at }
          : { x: lerp(wr.x, hd.x, f.at - 1), y: lerp(wr.y, hd.y, f.at - 1) };
        const ang = lerp(f.shut, f.ang + turn, e) * rad;
        const len = f.len * grow;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        const c = len * f.cov;
        return { f, base, ang, len, dx, dy, cx: base.x + dx * c, cy: base.y + dy * c };
      });
      const n = fs.length;
      ctx.save();
      ctx.translate(near ? lerp(3, -1, e) : -6, near ? -19 : -19.5);
      ctx.scale(this.sp.stretchK || 1.12, this.sp.stretchK || 1.12);
      ctx.globalAlpha *= clamp((s - 0.08) / 0.1, 0, 1);
      ctx.lineJoin = 'round';
      // --- flight feathers, the outermost first so each lies under its inner neighbour
      const c0 = under ? P.wingUnder : P.wingDark;
      const cP = under ? P.wingUnderDark : P.wingTip;
      const cS = under ? P.wingUnderDark : (P.wingSec || P.wingDark);
      for (let i = n - 1; i >= 0; i--) {
        const q = fs[i];
        const L = q.len;
        const w = q.f.w * lerp(0.8, 1, e);
        ctx.save();
        ctx.translate(q.base.x, q.base.y);
        ctx.rotate(q.ang);
        ctx.beginPath();
        ctx.moveTo(0, -w * 0.2);
        if (q.f.prim) {
          ctx.bezierCurveTo(L * 0.3, -w * 0.5, L * 0.7, -w * 0.5, L * 0.88, -w * 0.3);
          ctx.quadraticCurveTo(L * 0.985, -w * 0.12, L, w * 0.08);
          ctx.quadraticCurveTo(L * 0.97, w * 0.36, L * 0.84, w * 0.47);
        } else {
          ctx.bezierCurveTo(L * 0.3, -w * 0.52, L * 0.74, -w * 0.52, L * 0.92, -w * 0.36);
          ctx.quadraticCurveTo(L * 1.01, -w * 0.14, L, w * 0.1);
          ctx.quadraticCurveTo(L * 0.985, w * 0.4, L * 0.88, w * 0.5);
        }
        ctx.bezierCurveTo(L * 0.66, w * 0.58, L * 0.28, w * 0.5, 0, w * 0.2);
        ctx.closePath();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = P.outline;
        ctx.stroke();
        const g = ctx.createLinearGradient(L * 0.3, 0, L, 0);
        g.addColorStop(0, c0);
        g.addColorStop(q.f.prim ? 0.45 : 0.9, q.f.prim ? cP : cS);
        g.addColorStop(1, q.f.prim ? cP : cS);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(L * 0.25, -0.3);
        ctx.lineTo(L - 3.5, 0);
        ctx.lineWidth = 0.85;
        ctx.strokeStyle = under ? P.wingUnderLine : P.wingLine;
        ctx.stroke();
        ctx.restore();
      }
      // --- coverts over the roots of the flight feathers
      const cov = under ? (P.underCovert || P.bodyLight) : P.wing;
      const out = (pt, a, r) => ({ x: pt.x + Math.cos(a - PI / 2) * r, y: pt.y + Math.sin(a - PI / 2) * r });
      const l0 = out({ x: 0, y: 0 }, armA, 6);
      const l1 = out(wr, (armA + handA) / 2, 4.4);
      const l2 = out(hd, handA, 2.4);
      const top = { x: -6.5 * Math.cos(armA - 1.28) , y: -6.5 * Math.sin(armA - 1.28) };
      const lastF = fs[n - 1];
      // shoulder, down the leading edge, round the tip of the hand; `k` says how far along each feather the patch reaches
      const patch = (k) => {
        ctx.beginPath();
        ctx.moveTo(-top.x * 0.2 - 5, -5.5);
        ctx.quadraticCurveTo(l0.x - 2, l0.y - 5, (l0.x + l1.x) / 2 + 0.8, (l0.y + l1.y) / 2);
        ctx.quadraticCurveTo(l1.x + 0.5, l1.y, l2.x, l2.y);
        ctx.quadraticCurveTo(hd.x + lastF.dx * 4 + 1.2, hd.y + lastF.dy * 4, lerp(lastF.base.x, lastF.cx, k), lerp(lastF.base.y, lastF.cy, k));
        for (let i = n - 2; i >= 0; i--) ctx.lineTo(lerp(fs[i].base.x, fs[i].cx, k), lerp(fs[i].base.y, fs[i].cy, k));
        ctx.quadraticCurveTo(-12, -3, -top.x * 0.2 - 5, -5.5);
        ctx.closePath();
      };
      patch(1);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = P.outline;
      ctx.stroke();
      ctx.fillStyle = cov;
      ctx.fill();
      // greater coverts: one rounded feather over each flight feather
      for (let i = n - 1; i >= 0; i--) {
        const q = fs[i];
        const r = q.f.prim ? 3.1 : 4.5;
        ctx.save();
        ctx.translate(q.cx - q.dx * r * 1.2, q.cy - q.dy * r * 1.2);
        ctx.rotate(q.ang);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.9, r, 0, 0, PI * 2);
        ctx.lineWidth = 1.15;
        ctx.strokeStyle = P.outlineSoft || 'rgba(30,32,38,0.6)';
        ctx.stroke();
        ctx.fillStyle = cov;
        ctx.fill();
        ctx.restore();
      }
      // the smaller rows above them
      patch(0.56);
      ctx.fillStyle = cov;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = under ? P.wingUnderLine : P.wingEdge;
      for (const [k, r] of [[0.58, 3.7], [0.27, 3.2]]) {
        for (let i = 0; i < n; i++) {
          const q = fs[i];
          const x = lerp(q.base.x, q.cx, k) - q.dx * r;
          const y = lerp(q.base.y, q.cy, k) - q.dy * r;
          ctx.beginPath();
          ctx.arc(x, y, r, q.ang - 0.36 * PI, q.ang + 0.36 * PI);
          ctx.stroke();
        }
      }
      // the outline of the patch again where it is the edge of the wing
      ctx.beginPath();
      ctx.moveTo(fs[0].cx, fs[0].cy);
      ctx.quadraticCurveTo(-12, -3, -top.x * 0.2 - 5, -5.5);
      ctx.quadraticCurveTo(l0.x - 2, l0.y - 5, (l0.x + l1.x) / 2 + 0.8, (l0.y + l1.y) / 2);
      ctx.quadraticCurveTo(l1.x + 0.5, l1.y, l2.x, l2.y);
      ctx.quadraticCurveTo(hd.x + lastF.dx * 4 + 1.2, hd.y + lastF.dy * 4, lastF.cx, lastF.cy);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = P.outline;
      ctx.stroke();
      ctx.restore();
    }
    paintFoldedWing(ctx) {
      const P = this.P;
      foldedWingPath(ctx);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = P.outline;
      ctx.stroke();
      ctx.fillStyle = P.wing;
      ctx.fill();
      ctx.save();
      foldedWingPath(ctx);
      ctx.clip();
      // flight feathers (lower, darker part)
      ctx.beginPath();
      ctx.moveTo(11, -3);
      ctx.bezierCurveTo(8, 10, 2, 17, -1, 20);
      ctx.bezierCurveTo(-7, 27, -15, 33, -24, 40);
      ctx.bezierCurveTo(-26, 26, -27, 8, -22, -2);
      ctx.quadraticCurveTo(-6, 5, 11, -3);
      ctx.closePath();
      ctx.fillStyle = P.wingDark;
      ctx.fill();
      // primaries tip
      ctx.beginPath();
      ctx.moveTo(-5, 22);
      ctx.bezierCurveTo(-10, 28, -17, 34, -25, 41);
      ctx.bezierCurveTo(-26, 32, -26, 24, -24, 17);
      ctx.quadraticCurveTo(-14, 22, -5, 22);
      ctx.closePath();
      ctx.fillStyle = P.wingTip;
      ctx.fill();
      // covert scallops
      ctx.lineWidth = 1;
      ctx.strokeStyle = P.wingEdge;
      const rows = [[-19, 3.6], [-13, 4.0], [-6.5, 4.4]];
      rows.forEach(([y, r], ri) => {
        for (let i = -4; i <= 3; i++) {
          const x = i * (r * 1.75) + (ri % 2 ? r * 0.9 : 0) - 2;
          ctx.beginPath();
          ctx.arc(x, y, r, 0.16 * PI, 0.84 * PI);
          ctx.stroke();
        }
      });
      // long feather edges
      ctx.lineWidth = 1;
      ctx.strokeStyle = P.wingLine;
      const lines = [
        [[8, 0], [4, 12], [-8, 27]],
        [[1, 2], [-3, 14], [-14, 32]],
        [[-7, 3], [-10, 16], [-19, 36]],
        [[-15, 2], [-17, 16], [-23, 37]],
      ];
      for (const [a, b, c] of lines) {
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.quadraticCurveTo(b[0], b[1], c[0], c[1]);
        ctx.stroke();
      }
      ctx.restore();
    }
    drawFoldedWing(ctx, p) {
      const open = clamp(p.wingOpen, 0, 1);
      // the fanned wing of the side stretch appears over it first, then it goes
      const sd = clamp(p.sideStretch, 0, 1);
      const gone = Math.max(open, sd < 0.14 ? 0 : 0.3 + (sd - 0.14) * 2.2);
      if (gone > 0.5) return;
      ctx.save();
      ctx.globalAlpha *= gone < 0.3 ? 1 : 1 - (gone - 0.3) / 0.2;
      ctx.rotate(-open * 0.5);
      blit(ctx, this.sprites().wingFolded);
      ctx.restore();
    }

    // ---------- feet ----------
    drawToes(ctx, grounded) {
      const P = this.P;
      ctx.strokeStyle = P.foot;
      ctx.lineWidth = 3.7;
      if (grounded) {
        // two toes forward, one visible back toe, gripping the edge
        ctx.beginPath();
        ctx.moveTo(-0.5, -1.9);
        ctx.lineTo(8, -1.7);
        ctx.moveTo(-0.5, -1.9);
        ctx.lineTo(-6.5, -1.7);
        ctx.stroke();
        ctx.strokeStyle = P.footDark;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(1, -2.4);
        ctx.lineTo(5.2, -2.3);
        ctx.stroke();
        ctx.strokeStyle = P.claw;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(8.8, -1.6);
        ctx.quadraticCurveTo(11, -1.2, 10.4, 1.8);
        ctx.moveTo(-7.3, -1.6);
        ctx.quadraticCurveTo(-9.5, -1.2, -8.9, 1.8);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 2.6, 0, PI * 2);
        ctx.fillStyle = P.foot;
        ctx.fill();
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(5.5, -1.5, 5.2, 3);
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-4.5, -2, -4.6, 2.6);
        ctx.stroke();
        ctx.strokeStyle = P.claw;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(5.2, 3);
        ctx.lineTo(4.3, 4.8);
        ctx.moveTo(-4.6, 2.6);
        ctx.lineTo(-3.8, 4.4);
        ctx.stroke();
      }
    }

    // ---------- the whole bird ----------
    draw(ctx, pose) {
      const P = this.P;
      const sp = this.sp;
      const p = Object.assign(defaults(), pose);
      const fl = clamp(p.flight, 0, 1);
      const fluff = clamp(p.fluff, 0, 1);
      const sideN = clamp(p.sideStretch, 0, 1);      // stretching the side toward us...
      const sideF = clamp(-p.sideStretch, 0, 1);     // ...or the far side
      ctx.save();
      ctx.scale(p.facing < 0 ? -1 : 1, 1);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // --- skeleton. Perched, the body tips and bobs about the hips, which stay
      // over the feet; in the air it turns about its middle.
      const theta = 0.30 + p.bodyTilt + fl * 1.02;
      const bsx = (1 + 0.13 * fluff + 0.02 * p.breathe) * sp.bodyW;
      const bsy = (1 + 0.05 * fluff - 0.07 * p.squash + 0.012 * p.breathe) * sp.bodyH;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);
      const hip = { x: -0.9 + p.sway * 3.2, y: -17.3 + p.squash * 6 };
      const pvx = 9 * bsx;
      const pvy = 22 * bsy;
      const air = smooth(fl);
      const bc = {
        x: lerp(hip.x - (pvx * ct - pvy * st), -3 + p.sway * 3.2, air),
        y: lerp(hip.y - (pvx * st + pvy * ct), -41 + p.squash * 6.5, air),
      };
      const B = (x, y) => ({
        x: bc.x + x * bsx * ct - y * bsy * st,
        y: bc.y + x * bsx * st + y * bsy * ct,
      });
      const nb = B(2, -27);
      const ha = p.bodyTilt * 0.75 + fl * 0.78;
      const hvx = 6.1;
      const hvy = -13.8 - p.neck * 7.5 + fluff * 1.5;
      const hc = {
        x: nb.x + hvx * Math.cos(ha) - hvy * Math.sin(ha) + p.headDX,
        y: nb.y + hvx * Math.sin(ha) + hvy * Math.cos(ha) + p.headDY,
      };
      const hr = p.headRot + fl * 0.14 + p.bodyTilt * 0.25;
      const hs = (1 + 0.07 * fluff) * sp.headK;
      const bk = sp.beakK;

      const bodyXform = () => {
        ctx.translate(bc.x, bc.y);
        ctx.rotate(theta);
        ctx.scale(bsx, bsy);
      };
      const headXform = () => {
        ctx.translate(hc.x, hc.y);
        ctx.rotate(hr);
        ctx.scale(hs, hs);
      };

      // --- tail + far wing (behind everything)
      ctx.save();
      bodyXform();
      if (sideF > 0.02) this.drawStretchWing(ctx, sideF, false);
      this.drawTail(ctx, p);
      this.drawOpenWing(ctx, p, false);
      ctx.restore();

      // --- legs: knee fixed to the body, foot where it stands, the ankle
      // (the joint that bends backwards) worked out in between
      const offPerch = smooth((fl - 0.12) / 0.6);
      const dangle = clamp(p.dangle, 0, 1);
      const solveLeg = (near) => {
        const knee = B(near ? 12 : 5, near ? 21 : 23);
        let fx = (near ? 6 : -4) + (near ? p.nfX : p.ffX);
        let fy = -(near ? p.nfY : p.ffY);
        const lift = clamp(near ? p.nearFoot : p.farFoot, 0, 1);
        fx += lift * 1.5;
        fy -= lift * 9;
        let up = clamp(-fy / 3.5, 0, 1);              // toes let go once the foot is off the perch
        let stretch = 1;
        if (near && p.reach > 0.01) {
          const tgt = p.reachTo === 'head' ? { x: hc.x - 1, y: hc.y + 19 * hs } : { x: 17, y: -47 };
          const t = clamp(p.reach, 0, 1);
          fx = lerp(fx, tgt.x, t);
          fy = lerp(fy, tgt.y, t) - Math.sin(t * PI) * 5;
          if (t > 0.06) up = 1;
          stretch = 1 + 1.25 * t;                     // the thigh comes out of the feathers when he reaches up
        }
        const sd = near ? sideN : sideF;
        if (sd > 0.01) {
          // the leg goes straight out behind, toes loose
          const t = smooth(sd);
          fx = lerp(fx, knee.x - 27.5, t);
          fy = lerp(fy, knee.y + 11.5, t) - Math.sin(t * PI) * 2.5;
          up = Math.max(up, clamp(sd * 4, 0, 1));
          stretch = Math.max(stretch, 1 + 0.5 * t);
        }
        if (dangle > 0.01) {
          const sw = p.legSwing * 0.75 + (near ? 0.14 : -0.12);
          fx = lerp(fx, knee.x + 1 + Math.sin(sw) * 17.5, dangle);
          fy = lerp(fy, knee.y + Math.cos(sw) * 17.5, dangle);
          up = Math.max(up, dangle);
        }
        if (offPerch > 0.001) {
          const tk = B(near ? 4 : 0, near ? 31 : 32);
          fx = lerp(fx, tk.x, offPerch);
          fy = lerp(fy, tk.y, offPerch);
          up = Math.max(up, offPerch);
        }
        const l1 = 10.5 * stretch;
        const l2 = 9.5 * stretch;
        let dx = fx - knee.x;
        let dy = fy - knee.y;
        let d = Math.hypot(dx, dy) || 0.001;
        const max = l1 + l2 - 0.25;
        if (d > max) {
          fx = knee.x + dx / d * max;
          fy = knee.y + dy / d * max;
          dx = fx - knee.x;
          dy = fy - knee.y;
          d = max;
        }
        const dd = Math.max(d, Math.abs(l1 - l2) + 0.6);
        const a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd);
        const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
        const ux = dx / d;
        const uy = dy / d;
        const ankle = { x: knee.x + ux * a - uy * h, y: knee.y + uy * a + ux * h };
        return { near, knee, ankle, foot: { x: fx, y: fy }, up, back: sd };
      };
      const legShape = (L, grow, noKnee) => {
        // feathered "trousers": a puff at the knee tapering to the ankle
        const tx = L.ankle.x - L.knee.x;
        const ty = L.ankle.y - L.knee.y;
        const tl = Math.hypot(tx, ty) || 1;
        const px = -ty / tl;
        const py = tx / tl;
        const r1 = 6.4 + grow;
        const r2 = 3.2 + grow;
        if (!noKnee) {
          ctx.beginPath();
          ctx.ellipse(L.knee.x, L.knee.y, 7.4 + grow, 8.6 + grow, 0.2, 0, PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.moveTo(L.knee.x + px * r1, L.knee.y + py * r1);
        ctx.lineTo(L.ankle.x + px * r2, L.ankle.y + py * r2);
        ctx.lineTo(L.ankle.x - px * r2, L.ankle.y - py * r2);
        ctx.lineTo(L.knee.x - px * r1, L.knee.y - py * r1);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(L.ankle.x, L.ankle.y, r2, 0, PI * 2);
        ctx.fill();
      };
      const legOutline = (L, noKnee) => {
        ctx.fillStyle = P.outline;
        legShape(L, 1.5, noKnee);
      };
      const legFill = (L) => {
        ctx.fillStyle = L.near ? P.thigh : P.thighFar;
        legShape(L, 0);
        if (L.near && P.thighScallop) {
          ctx.lineWidth = 1;
          ctx.strokeStyle = P.thighScallop;
          for (const [sx2, sy2] of [[-2.5, 1.5], [2.5, 3.5], [-0.5, 6]]) {
            ctx.beginPath();
            ctx.arc(L.knee.x + sx2, L.knee.y + sy2 - 2, 3.4, 0.16 * PI, 0.84 * PI);
            ctx.stroke();
          }
        }
        // bare shank
        ctx.beginPath();
        ctx.moveTo(L.ankle.x, L.ankle.y);
        ctx.lineTo(L.foot.x - 0.3, L.foot.y - 1.8);
        ctx.lineWidth = 6.2;
        ctx.strokeStyle = P.outline;
        ctx.stroke();
        ctx.lineWidth = 4.1;
        ctx.strokeStyle = L.near ? P.foot : P.footDark;
        ctx.stroke();
        ctx.save();
        ctx.translate(L.foot.x, L.foot.y);
        if (L.up > 0.5 && p.grip > 0.5) {
          // toes wrapped round an upright bar
          ctx.rotate(-PI / 2);
          this.drawToes(ctx, true);
          ctx.restore();
          return;
        }
        if (L.up > 0.5) {
          if (L.near && p.reach > 0.5) ctx.rotate(-0.7);
          else ctx.rotate(offPerch * (theta - 0.9) + dangle * (1 - offPerch) * 0.5 + L.back * 1.15);
          ctx.scale(0.9, 0.9);
        }
        this.drawToes(ctx, L.up <= 0.5);
        ctx.restore();
      };
      const farLeg = solveLeg(false);
      const nearLeg = solveLeg(true);
      legOutline(farLeg);
      legFill(farLeg);

      // --- silhouette: outline pass then fill pass so the joints merge
      const neckLine = () => {
        ctx.beginPath();
        ctx.moveTo(nb.x - 1, nb.y + 6);
        ctx.lineTo(hc.x - 2, hc.y + 3);
      };
      const neckW = 29 * (1 + 0.10 * fluff) * sp.neckK;
      const S = this.sprites();
      neckLine();
      ctx.lineWidth = neckW + 3.2;
      ctx.strokeStyle = P.outline;
      ctx.stroke();
      legOutline(nearLeg);
      ctx.save();
      bodyXform();
      blit(ctx, S.body);
      ctx.restore();
      neckLine();
      ctx.lineWidth = neckW;
      ctx.strokeStyle = P.head;
      ctx.stroke();

      // --- near leg (in front of the body)
      legFill(nearLeg);
      const footPos = nearLeg.foot;

      // --- near wing
      ctx.save();
      bodyXform();
      this.drawFoldedWing(ctx, p);
      this.drawOpenWing(ctx, p, true);
      if (sideN > 0.02) this.drawStretchWing(ctx, sideN, true);
      ctx.restore();
      if (sideN > 0.25) {
        // the stretched leg lies along the front edge of that wing, on our side of it
        ctx.save();
        ctx.globalAlpha *= clamp((sideN - 0.25) / 0.3, 0, 1);
        legOutline(nearLeg, true);
        legFill(nearLeg);
        ctx.restore();
      }

      // --- head
      ctx.save();
      headXform();
      // raised nape feathers
      if (p.crest > 0.02 || fluff > 0.3) {
        const c = Math.max(p.crest, (fluff - 0.3) * 0.9);
        ctx.fillStyle = P.head;
        ctx.strokeStyle = P.outline;
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 5; i++) {
          const a = PI * (1.02 + i * 0.105);
          const r0 = 18.2;
          const r1 = 18.2 + 6.5 * c;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a - 0.11) * r0, Math.sin(a - 0.11) * r0);
          ctx.quadraticCurveTo(Math.cos(a - 0.05) * r1, Math.sin(a - 0.05) * r1,
            Math.cos(a + 0.02) * r1, Math.sin(a + 0.02) * r1);
          ctx.lineTo(Math.cos(a + 0.11) * r0, Math.sin(a + 0.11) * r0);
          ctx.stroke();
          ctx.fill();
        }
      }
      blit(ctx, S.headBase);
      ctx.restore();
      // patch over the head outline where the neck joins
      ctx.beginPath();
      ctx.moveTo(lerp(hc.x, nb.x, 0.62) - 1.2, lerp(hc.y, nb.y, 0.62) + 3);
      ctx.lineTo(hc.x - 2.5, hc.y + 4);
      ctx.lineWidth = neckW - 5;
      ctx.strokeStyle = P.head;
      ctx.stroke();
      if (P.neckFront) {
        // pale throat: the front half of the neck, joining the face to the breast
        const ax = nb.x - 1;
        const ay = nb.y + 6;
        const bx = hc.x - 2;
        const by = hc.y + 3;
        const nl = Math.hypot(bx - ax, by - ay) || 1;
        let nx = -(by - ay) / nl;
        let ny = (bx - ax) / nl;
        if (nx < 0) { nx = -nx; ny = -ny; }
        const off = neckW * 0.27;
        ctx.beginPath();
        ctx.moveTo(ax + nx * off, ay + ny * off);
        ctx.lineTo(bx + nx * off, by + ny * off);
        ctx.lineWidth = neckW * 0.46;
        ctx.strokeStyle = P.neckFront;
        ctx.stroke();
      }

      ctx.save();
      headXform();
      blit(ctx, S.headDetail);

      // beak — lower mandible first
      const open = clamp(p.beakOpen, 0, 1);
      ctx.save();
      ctx.translate(13, 0);
      ctx.scale(bk, bk);
      ctx.translate(-13, 0);
      ctx.save();
      ctx.translate(15, 3.2);
      ctx.rotate(open * 0.62);
      blit(ctx, S.beakLower);
      ctx.restore();
      if (open > 0.15) {
        // dark mouth + tongue
        ctx.beginPath();
        ctx.moveTo(15.5, 3.4);
        ctx.lineTo(23, 4.6);
        ctx.lineTo(15.5 + 7.6 * Math.cos(0.15 + open * 0.62), 3.4 + 7.6 * Math.sin(0.15 + open * 0.62));
        ctx.closePath();
        ctx.fillStyle = '#3a2226';
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(19, 5.2 + open * 1.6, 2.6, 1.3, 0.25 + open * 0.3, 0, PI * 2);
        ctx.fillStyle = '#6b5a5e';
        ctx.fill();
      }
      // upper mandible
      ctx.save();
      ctx.translate(15, -4);
      ctx.rotate(-open * 0.12);
      ctx.translate(-15, 4);
      blit(ctx, S.beakUpper);
      ctx.restore();
      ctx.restore(); // beak scale

      // eye
      const ex = 7.2;
      const ey = -3.8;
      const er = sp.eyeR;
      const blink = clamp(Math.max(p.blink, p.happy), 0, 1);
      if (P.eyeRing && sp.ringW) {
        ctx.beginPath();
        ctx.arc(ex, ey, er + sp.ringW, 0, PI * 2);
        ctx.fillStyle = P.eyeRing;
        ctx.fill();
        if (sp.ringW > 1.5) {
          ctx.lineWidth = 0.8;
          ctx.strokeStyle = 'rgba(60,50,40,0.45)';
          ctx.stroke();
        }
      }
      if (blink < 0.92) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(ex, ey, er, 0, PI * 2);
        ctx.fillStyle = P.iris;
        ctx.fill();
        ctx.clip();
        const px = ex + clamp(p.lookX, -1, 1) * 1.5;
        const py = ey + clamp(p.lookY, -1, 1) * 1.3;
        ctx.beginPath();
        ctx.arc(px, py, 2.45 * clamp(p.pupil, 0.4, 1.5), 0, PI * 2);
        ctx.fillStyle = P.pupil;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px - 1.2, py - 1.3, 0.95, 0, PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.fill();
        // eyelids close from above and below
        if (blink > 0.02) {
          ctx.fillStyle = P.lid;
          ctx.fillRect(ex - er - 1, ey - er - 1, er * 2 + 2, (er + 1) * blink * 1.05);
          ctx.fillRect(ex - er - 1, ey + er + 1 - (er + 1) * blink * 0.95, er * 2 + 2, (er + 1) * blink);
        }
        ctx.restore();
        ctx.beginPath();
        ctx.arc(ex, ey, er, 0, PI * 2);
        ctx.lineWidth = 1.15;
        ctx.strokeStyle = 'rgba(30,30,34,0.9)';
        ctx.stroke();
      } else {
        ctx.beginPath();
        if (p.happy > 0.5) ctx.arc(ex, ey + 2.2, 4.2, 1.15 * PI, 1.85 * PI); // ^ smile
        else ctx.arc(ex, ey - 2.4, 4.2, 0.15 * PI, 0.85 * PI);              // ‿ asleep
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = 'rgba(30,30,34,0.92)';
        ctx.stroke();
      }

      if (p.item && p.itemAt === 'beak') {
        ctx.save();
        const cur = p.item === 'cursor';
        ctx.translate(13 + (cur ? 12 : 13.5) * bk, (cur ? 9 : 8.5 + open * 2) * bk);
        drawItem(ctx, p.item, p.itemBite);
        ctx.restore();
      }
      ctx.restore(); // head

      if (p.item && p.itemAt === 'foot' && footPos) {
        ctx.save();
        ctx.translate(footPos.x + 3.5, footPos.y - 2.5);
        drawItem(ctx, p.item, p.itemBite);
        ctx.restore();
        // toes wrap in front of the item
        ctx.save();
        ctx.translate(footPos.x, footPos.y);
        ctx.rotate(-0.7);
        this.drawToes(ctx, false);
        ctx.restore();
      }

      ctx.restore();
      // useful anchor points for the caller (already mirrored for facing)
      const f = p.facing < 0 ? -1 : 1;
      const beakLocal = { x: (13 + 14 * bk) * hs, y: 9 * bk * hs };
      const cr = Math.cos(hr);
      const sr = Math.sin(hr);
      return {
        head: { x: f * hc.x, y: hc.y },
        beak: {
          x: f * (hc.x + beakLocal.x * cr - beakLocal.y * sr),
          y: hc.y + beakLocal.x * sr + beakLocal.y * cr,
        },
        body: { x: f * bc.x, y: bc.y },
        headR: 19 * hs,
      };
    }
  }

  const rigs = {};
  function rig(id) {
    const sp = SPECIES[id] || SPECIES.grey;
    return rigs[sp.id] || (rigs[sp.id] = new Rig(sp));
  }

  K.PAL = GREY;
  K.SPECIES = SPECIES;
  K.poseDefaults = defaults;
  K.rig = rig;
  K.drawBird = (ctx, pose, species) => rig(species).draw(ctx, pose);
  K.drawItem = drawItem;
  K.setBirdScale = (pxPerUnit, species) => rig(species).setScale(pxPerUnit);
})();
