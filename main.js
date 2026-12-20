// ba8ba8an — main process: the transparent overlay window, the tray menu,
// settings, and the feed of desktop facts (windows, pointer, typing) to the bird.
'use strict';
const { app, BrowserWindow, screen, ipcMain, Tray, Menu, nativeImage, globalShortcut, powerMonitor, session, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const DEV = process.argv.includes('--dev');
const isWin = process.platform === 'win32';

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (isWin) app.setAppUserModelId('ba8ba8an.DesktopBird');

// ------------------------------------------------------------ files + log
const dataDir = app.getPath('userData');
// The app was called Kasuku before 2.5: bring the birds, their words and the
// user's recordings over from the old data folder the first time.
try {
  const old = path.join(path.dirname(dataDir), 'Kasuku');
  if (!fs.existsSync(path.join(dataDir, 'state.json')) && fs.existsSync(path.join(old, 'state.json'))) {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.copyFileSync(path.join(old, 'state.json'), path.join(dataDir, 'state.json'));
    if (fs.existsSync(path.join(old, 'my-calls'))) fs.cpSync(path.join(old, 'my-calls'), path.join(dataDir, 'my-calls'), { recursive: true });
  }
} catch (e) { /* start fresh */ }
const stateFile = path.join(dataDir, 'state.json');
const logFile = path.join(dataDir, 'ba8ba8an.log');
function log(...a) {
  const line = new Date().toISOString() + ' ' + a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ') + '\n';
  try {
    if (fs.existsSync(logFile) && fs.statSync(logFile).size > 1_000_000) fs.renameSync(logFile, logFile + '.old');
    fs.appendFileSync(logFile, line);
  } catch (e) { /* ignore */ }
}
process.on('uncaughtException', (e) => log('uncaught', String(e && e.stack || e)));
process.on('unhandledRejection', (e) => log('unhandled', String(e && e.stack || e)));

// the birds you can keep; one or two of them are out of the cage at a time.
// kind: the species (it decides the recorded calls). was: the name this bird had before version 2.1.
const SPECIES = [
  { id: 'grey', kind: 'grey', label: 'African grey', name: 'Mido', was: 'Kasuku', words: ['Hello', 'Mido'] },
  { id: 'quaker', kind: 'quaker', label: 'Blue quaker', name: 'Bosaynet', was: 'Pico', words: ['Hi!', 'Bosaynet'] },
  { id: 'quaker2', kind: 'quaker', label: 'Blue quaker', name: 'Bassant', words: ['Hello', 'Bassant'] },
  { id: 'quaker3', kind: 'quaker', label: 'Blue quaker', name: 'Bolbol', words: ['Hi!', 'Bolbol'] },
  { id: 'quaker4', kind: 'quaker', label: 'Blue quaker', name: 'Bassanta', words: ['Hey!', 'Bassanta'] },
  { id: 'ringneck', kind: 'ringneck', label: 'Blue ringneck', name: 'Mar3y', was: 'Zuri', words: ['Hello', 'Mar3y'] },
  { id: 'ringneck2', kind: 'ringneck', label: 'Baby blue ringneck', name: 'Baby Mar3y', words: ['Hi!', 'Mar3y'] },
  { id: 'senegal', kind: 'senegal', label: 'Senegal parrot', name: 'Felfel', was: 'Mango', words: ['Hey!', 'Felfel'] },
  { id: 'conure', kind: 'conure', label: 'Pineapple conure', name: 'Koko and S', was: 'Kiwi', words: ['Hi!', 'Koko'] },
];
const SP = Object.fromEntries(SPECIES.map((s) => [s.id, s]));
const freshBird = (s) => ({ name: s.name, words: s.words.map((text) => ({ text })), call: 'mix' });
const DEFAULTS = {
  v: 3,
  flock: ['grey', 'quaker'],
  birds: Object.fromEntries(SPECIES.map((s) => [s.id, freshBird(s)])),
  settings: {
    sound: true, volume: 0.4, words: true, screams: 'rare', mischief: true, typingBob: true, music: true, whistle: false,
    size: 'medium', autostart: false, hotkey: 'Control+Alt+K',
    timerRepeat: false, timerText: "Time's up!", quietAnnounce: true,
    quietHours: false, quietFrom: '23:00', quietTo: '07:00', pomoFocus: 25, pomoBreak: 5,
  },
  stats: { born: Date.now() },
  moods: {},
  firstRunDone: false,
  cageHintDone: false,
};
let state = JSON.parse(JSON.stringify(DEFAULTS));
// version 2.1 gave the birds their real names: one that still has the old stock name takes the new one
function rename(bird, sp) {
  if (!sp.was || bird.name !== sp.was) return;
  for (const w of bird.words) if (w.text === sp.was) w.text = sp.name;
  bird.name = sp.name;
}
const cleanText = (t, max) => String(t === undefined || t === null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, max);
function loadState() {
  let s;
  try { s = JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch (e) { return; /* first run */ }
  try {
    const next = JSON.parse(JSON.stringify(DEFAULTS));
    Object.assign(next.settings, s.settings || {});
    for (const k of ['voice', 'showHome', 'homeX']) delete next.settings[k];
    next.stats = Object.assign({ born: Date.now() }, s.stats || {});
    next.firstRunDone = !!s.firstRunDone;
    next.cageHintDone = !!s.cageHintDone;
    if (s.v >= 2) {
      for (const sp of SPECIES) {
        const b = s.birds && s.birds[sp.id];
        if (!b) continue;
        next.birds[sp.id] = {
          name: cleanText(b.name, 24) || sp.name,
          words: (Array.isArray(b.words) ? b.words : []).map((w) => Object.assign({ text: cleanText(w && w.text, 40) }, w && typeof w.sound === 'string' && /^[\w.-]+$/.test(w.sound) ? { sound: w.sound } : {})).filter((w) => w.text).slice(0, 60),
          call: typeof b.call === 'number' || b.call === 'none' ? b.call : 'mix',
          mine: (Array.isArray(b.mine) ? b.mine : []).filter((m) => m && typeof m.file === 'string').map((m) => ({ file: m.file, label: cleanText(m.label, 30) || 'My recording' })).slice(0, 12),
        };
        if (s.v < 3) rename(next.birds[sp.id], sp);
      }
      const fl = (Array.isArray(s.flock) ? s.flock : []).filter((id, i, a) => SP[id] && a.indexOf(id) === i).slice(0, 2);
      if (fl.length) next.flock = fl;
      next.moods = s.moods && typeof s.moods === 'object' ? s.moods : {};
    } else {
      // version 1 had one grey parrot with a name and the words he was taught: keep them all
      const words = (Array.isArray(s.words) ? s.words : []).map((w) => ({ text: cleanText(w && w.text, 40) })).filter((w) => w.text);
      next.birds.grey.name = cleanText(s.name, 24) || SP.grey.name;
      if (words.length) next.birds.grey.words = words;
      rename(next.birds.grey, SP.grey);
      if (s.mood) next.moods.grey = s.mood;
      if (s.settings && Number.isFinite(s.settings.homeX)) next.settings.cageX = s.settings.homeX;   // the cage goes where his stand stood
      try { fs.copyFileSync(stateFile, path.join(dataDir, 'state.v1.json')); } catch (e) { /* ignore */ }
    }
    state = next;
  } catch (e) { log('state unreadable, starting fresh', e.message); }
}
// recordings of real birds that ship with the app: { species: [{ file, label, dur, gain, credit }] }
let calls = {};
let stockCalls = {};
// the user's own recordings, one list per bird, copied into <data>/my-calls
const myDir = path.join(dataDir, 'my-calls');
const MY_EXT = ['mp3', 'wav', 'ogg', 'oga', 'opus', 'm4a', 'aac', 'flac', 'webm'];
function mergeCalls() {
  for (const sp of SPECIES) {
    const b = state.birds[sp.id];
    b.mine = (Array.isArray(b.mine) ? b.mine : []).filter((m) => m && /^[\w.-]+$/.test(m.file || '') && fs.existsSync(path.join(myDir, m.file)));
    const stock = stockCalls[sp.id] || [];
    // a word can have one of these recordings tied to it: it then plays when the bird says the word
    for (const w of b.words) if (w.sound && !b.mine.some((m) => m.file === w.sound)) delete w.sound;
    calls[sp.id] = stock.concat(b.mine.map((m) => {
      const w = b.words.find((q) => q.sound === m.file);
      return {
        file: require('url').pathToFileURL(path.join(myDir, m.file)).href, label: String(m.label || 'My recording'), dur: 0, gain: 1,
        credit: w ? `plays when the bird says “${w.text}”` : 'your own recording', mine: true, name: m.file, word: w ? w.text : '',
      };
    }));
    if (typeof b.call === 'number' && b.call >= calls[sp.id].length) b.call = 'mix';
  }
}
// forWord: the text of one of the bird's words to tie the new recording to (it is then not a scream)
async function addMyCall(id, forWord) {
  if (!SP[id]) return;
  const r = await dialog.showOpenDialog(birdsWin && !birdsWin.isDestroyed() ? birdsWin : undefined, {
    title: 'Choose a recording of your parrot', properties: ['openFile'], filters: [{ name: 'Sound', extensions: MY_EXT }],
  });
  if (r.canceled || !r.filePaths[0]) return;
  const src = r.filePaths[0];
  const ext = path.extname(src).slice(1).toLowerCase();
  try {
    if (!MY_EXT.includes(ext)) throw new Error('That is not a sound file ba8ba8an can play.');
    if (fs.statSync(src).size > 25 * 1024 * 1024) throw new Error('That file is larger than 25 MB. Cut out a short clip first.');
    fs.mkdirSync(myDir, { recursive: true });
    const file = `${id}-${Date.now()}.${ext}`;
    fs.copyFileSync(src, path.join(myDir, file));
    const b = state.birds[id];
    b.mine = (b.mine || []).concat([{ file, label: cleanText(path.basename(src, path.extname(src)).replace(/[_-]+/g, ' '), 30) || 'My recording' }]).slice(-12);
    const w = forWord ? b.words.find((q) => q.text === forWord) : null;
    if (w) w.sound = file;
    mergeCalls();
    if (!w) b.call = calls[id].length - 1;         // a new scream is chosen straight away
    saveState();
    command('calls', calls);
    command('birds', state.birds);
    if (w) command('learn', { id, text: w.text }); // the bird says the word, with its sound
    else command('hear', { id, index: b.call });
  } catch (e) {
    dialog.showMessageBox({ type: 'warning', title: 'ba8ba8an', message: 'The recording could not be added.', detail: String(e.message || e) }).catch(() => {});
  }
}
function removeMyCall(id, index) {
  if (!SP[id]) return;
  const b = state.birds[id];
  const k = index - (stockCalls[id] || []).length;
  if (!Number.isInteger(k) || k < 0 || !b.mine || k >= b.mine.length) return;
  try { fs.unlinkSync(path.join(myDir, b.mine[k].file)); } catch (e) { /* already gone */ }
  b.mine.splice(k, 1);
  if (b.call === index) b.call = 'mix';
  else if (typeof b.call === 'number' && b.call > index) b.call -= 1;
  mergeCalls();
  saveState();
  command('calls', calls);
  command('birds', state.birds);
}
// tie one of the bird's own recordings (by its place in the call list) to a word, or untie it (index null)
function setWordSound(id, text, index) {
  if (!SP[id]) return;
  const b = state.birds[id];
  const w = b.words.find((q) => q.text === text);
  if (!w) return;
  if (index === null || index === undefined) delete w.sound;
  else {
    const m = (b.mine || [])[index - (stockCalls[id] || []).length];
    if (!Number.isInteger(index) || !m) return;
    for (const q of b.words) if (q.sound === m.file) delete q.sound;   // one word per recording
    w.sound = m.file;
    if (b.call === index) b.call = 'mix';
  }
  mergeCalls();
  saveState();
  command('calls', calls);
  command('birds', state.birds);
  if (w.sound) command('learn', { id, text: w.text });
}
function loadCalls() {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(__dirname, 'assets', 'calls', 'calls.json'), 'utf8'));
    for (const sp of SPECIES) {
      stockCalls[sp.id] = (Array.isArray(raw[sp.kind]) ? raw[sp.kind] : [])
        .filter((c) => c && /^[\w.-]+$/.test(c.file || '') && fs.existsSync(path.join(__dirname, 'assets', 'calls', c.file)))
        .map((c) => ({ file: c.file, label: String(c.label || 'Call'), dur: +c.dur || 1, gain: +c.gain || 1, credit: String(c.credit || '') }));
    }
  } catch (e) { stockCalls = {}; log('no recorded calls', e.message); }
  mergeCalls();
}
const flockNames = () => state.flock.map((id) => state.birds[id].name);
const joinNames = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' & ' + a[a.length - 1] : a[0] || '');
let saveTimer = null;
function saveState() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(stateFile + '.tmp', JSON.stringify(state, null, 1));
      fs.renameSync(stateFile + '.tmp', stateFile);
    } catch (e) { log('save failed', e.message); }
  }, 300);
}

// ------------------------------------------------------------ win32
let win32 = null;
if (isWin) {
  try { win32 = require('./win32'); } catch (e) { log('win32 unavailable', String(e && e.stack || e)); }
}
let meter = null;

// ------------------------------------------------------------ overlay
let overlay = null;
let tray = null;
let birdsWin = null;
let timerWin = null;
let birdsTab = 'grey';
let cageOpen = false;      // what the page last told us about the cage door
let layout = null;          // { bounds, displays }
let paused = false;         // hidden because everything is fullscreen
let rendererReady = false;
let trackIds = [];         // windows the birds stand on: followed at full rate
let keyCount = 0;
let keysSeen = 0;
let rawKeys = false;
let lastInput = 0;
let lastCursor = { x: 0, y: 0 };
let fullscreenIds = '';
let timer = null;           // { until, handle, minutes, text }
let quiet = null;           // { until, handle, open, why: 'manual' | 'pomodoro' | 'hours' }
let pomo = null;            // { focus, rest, phase, until, round, handle }
let quietSkip = 0;          // quiet hours were ended by hand: leave them off until this time
let lastWindows = [];

const send = (ch, ...a) => { if (overlay && !overlay.isDestroyed() && rendererReady) overlay.webContents.send(ch, ...a); };
const command = (name, data) => send('command', name, data);

function dipRect(r) {
  if (isWin && screen.screenToDipRect) {
    const d = screen.screenToDipRect(null, { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.w), height: Math.round(r.h) });
    return { x: d.x, y: d.y, w: d.width, h: d.height };
  }
  return r;
}

// Which displays the bird may use: those without a fullscreen app, at one scale.
function computeLayout(busyDisplayIds) {
  const all = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  let ok = all.filter((d) => !busyDisplayIds.has(d.id) && d.scaleFactor === primary.scaleFactor);
  if (!ok.length) ok = all.filter((d) => !busyDisplayIds.has(d.id)).slice(0, 1);
  if (!ok.length) return null;
  ok.sort((a, b) => (a.id === primary.id ? -1 : b.id === primary.id ? 1 : a.bounds.x - b.bounds.x));
  const box = (ds) => {
    const x1 = Math.min(...ds.map((d) => d.workArea.x));
    const y1 = Math.min(...ds.map((d) => d.workArea.y));
    const x2 = Math.max(...ds.map((d) => d.workArea.x + d.workArea.width));
    const y2 = Math.max(...ds.map((d) => d.workArea.y + d.workArea.height));
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  };
  let b = box(ok);
  const hitsBusy = (bb) => all.some((d) => busyDisplayIds.has(d.id) &&
    d.bounds.x < bb.x + bb.w && d.bounds.x + d.bounds.width > bb.x && d.bounds.y < bb.y + bb.h && d.bounds.y + d.bounds.height > bb.y);
  if (hitsBusy(b)) { ok = ok.slice(0, 1); b = box(ok); }
  // a taskbar that auto-hides leaves the work area equal to the screen: never cover a whole screen exactly
  if (ok.some((d) => d.workArea.height === d.bounds.height && d.workArea.width === d.bounds.width)) b.h -= 1;
  // the window reaches a little below the work area so his tail can hang in front of a bottom taskbar
  // (only when every screen he uses has one, and never down to the screen's edge)
  const skirt = Math.max(0, Math.min(44, ...ok.map((d) => (d.bounds.y + d.bounds.height) - (d.workArea.y + d.workArea.height) - 2)));
  return {
    bounds: b,
    skirt,
    displays: ok.map((d) => ({
      id: d.id, x: d.bounds.x, y: d.bounds.y, w: d.bounds.width, h: d.bounds.height,
      wx: d.workArea.x, wy: d.workArea.y, ww: d.workArea.width, wh: d.workArea.height,
    })),
  };
}

function applyLayout(busy) {
  const next = computeLayout(busy);
  const wasPaused = paused;
  if (!next) {
    paused = true;
    if (overlay && overlay.isVisible()) overlay.hide();
    if (!wasPaused) { log('paused: fullscreen everywhere'); send('status', { idle: 0, paused: true }); }
    return;
  }
  paused = false;
  const changed = !layout || JSON.stringify(layout) !== JSON.stringify(next);
  layout = next;
  if (!overlay) return;
  if (changed) {
    overlay.setBounds({ x: next.bounds.x, y: next.bounds.y, width: next.bounds.w, height: next.bounds.h + (next.skirt || 0) });
    const got = overlay.getBounds();
    log('layout', next.bounds, 'window is', got, 'displays', next.displays.length);
    sendInit();
  }
  if (!overlay.isVisible()) { overlay.showInactive(); overlay.setAlwaysOnTop(true, 'screen-saver'); }
  if (wasPaused) send('status', { idle: 0, paused: false });
}

function sendInit() {
  if (!layout) return;
  // the very first launch gets a hello; people who had version 1 get one hint about the cage
  const intro = !state.firstRunDone ? 'full' : !state.cageHintDone ? 'cage' : null;
  let idle = 0;
  try { idle = powerMonitor.getSystemIdleTime(); } catch (e) { /* ignore */ }
  send('init', { bounds: layout.bounds, displays: layout.displays, state, intro, real: !!win32, calls, idle });
}

function createOverlay() {
  layout = computeLayout(new Set()) || { bounds: { x: 0, y: 0, w: 800, h: 600 }, displays: [] };
  const b = layout.bounds;
  overlay = new BrowserWindow({
    x: b.x, y: b.y, width: b.w, height: b.h,
    transparent: true, frame: false, resizable: false, movable: false, minimizable: false, maximizable: false,
    fullscreenable: false, skipTaskbar: true, focusable: false, hasShadow: false, alwaysOnTop: true, show: false,
    backgroundColor: '#00000000', title: 'ba8ba8an',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false,
      backgroundThrottling: false, sandbox: true, spellcheck: false,
    },
  });
  overlay.setAlwaysOnTop(true, 'screen-saver');
  overlay.setIgnoreMouseEvents(true, { forward: true });
  overlay.setBounds({ x: b.x, y: b.y, width: b.w, height: b.h + (layout.skirt || 0) });
  overlay.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  overlay.once('ready-to-show', () => { if (!paused) overlay.showInactive(); });
  overlay.webContents.on('render-process-gone', (_e, d) => {
    log('renderer gone', d.reason);
    rendererReady = false;
    setTimeout(() => { if (overlay && !overlay.isDestroyed()) overlay.reload(); }, 1000);
  });
  overlay.webContents.on('console-message', (_e, level, message) => { if (level >= 2 || DEV) log('page:', message); });
  overlay.on('closed', () => { overlay = null; });

  if (win32) {
    try {
      const h = overlay.getNativeWindowHandle();
      const hwnd = h.length >= 8 ? Number(h.readBigUInt64LE(0)) : h.readUInt32LE(0);
      const err = win32.registerKeyboard(hwnd);
      if (err) log(err);
      else {
        rawKeys = true;
        overlay.hookWindowMessage(0x00FF /* WM_INPUT */, (_wParam, lParam) => {
          const lp = lParam.length >= 8 ? lParam.readBigUInt64LE(0) : lParam.readUInt32LE(0);
          const down = win32.isKeyDown(lp);
          if (down === true) { keyCount += 1; keysSeen += 1; }
          else if (down === null) { keyCount += 0.5; keysSeen += 0.5; }
        });
        log('typing detection: raw keyboard events (counted, never read)');
      }
    } catch (e) { log('raw input setup failed', e.message); }
  }
}

// ------------------------------------------------------------ desktop polling
const firstSeen = new Map();
function classify(raw) {
  const all = screen.getAllDisplays();
  const list = [];
  const now = Date.now();
  const alive = new Set();
  for (const w of raw) {
    alive.add(w.id);
    if (!firstSeen.has(w.id)) firstSeen.set(w.id, now);
    if (w.own) continue;
    if (w.cls === 'Progman' || w.cls === 'WorkerW' || w.cls === 'Shell_TrayWnd' || w.cls === 'Shell_SecondaryTrayWnd') continue;
    if (w.ghost) continue;                                   // click-through overlays are not really "there"
    const r = dipRect(w);
    // invisible full-screen helper layers (overlays of GPU tools, screen recorders…)
    const covers = all.some((d) => r.x <= d.bounds.x && r.y <= d.bounds.y && r.x + r.w >= d.bounds.x + d.bounds.width && r.y + r.h >= d.bounds.y + d.bounds.height);
    // (they are layered, never take focus, and blanket nearly a whole screen)
    const blanket = all.some((d) => {
      const ix = Math.max(0, Math.min(r.x + r.w, d.bounds.x + d.bounds.width) - Math.max(r.x, d.bounds.x));
      const iy = Math.max(0, Math.min(r.y + r.h, d.bounds.y + d.bounds.height) - Math.max(r.y, d.bounds.y));
      return ix * iy >= 0.9 * d.bounds.width * d.bounds.height;
    });
    if (blanket && w.layered && (w.noact || w.tool)) continue;
    const settled = now - firstSeen.get(w.id) > 1800;         // not a window that only just flashed up
    const perch = settled && !w.tool && !w.noact && w.framed && w.cls !== 'Windows.UI.Core.CoreWindow' && w.cls !== 'XamlExplorerHostIslandWindow';
    // menus, tooltips and other small pop-ups come and go: he simply stays put when one overlaps him
    if (!perch && (w.tool || w.noact || !w.framed) && r.w * r.h < 90000) continue;
    if (!settled && r.w * r.h < 90000) continue;
    list.push({ id: w.id, x: r.x, y: r.y, w: r.w, h: r.h, perch, cls: w.cls, covers, flags: (w.tool ? 't' : '') + (w.layered ? 'l' : '') + (w.noact ? 'n' : '') + (w.framed ? 'f' : '') });
  }
  for (const id of firstSeen.keys()) if (!alive.has(id)) firstSeen.delete(id);
  return list;
}
function pollWindows() {
  if (!overlay || !win32) return;
  let list;
  try { list = classify(win32.listWindows(process.pid)); } catch (e) { log('listWindows failed', e.message); return; }
  lastWindows = list;
  // a display is "busy" when the front-most thing at its centre covers all of it (a game, a fullscreen video)
  const busy = new Set();
  for (const d of screen.getAllDisplays()) {
    const cx = d.bounds.x + d.bounds.width / 2;
    const cy = d.bounds.y + d.bounds.height / 2;
    const top = list.find((w) => cx >= w.x && cx < w.x + w.w && cy >= w.y && cy < w.y + w.h);
    if (top && top.x <= d.bounds.x && top.y <= d.bounds.y && top.x + top.w >= d.bounds.x + d.bounds.width && top.y + top.h >= d.bounds.y + d.bounds.height) busy.add(d.id);
  }
  const key = [...busy].sort().join(',');
  if (key !== fullscreenIds) { fullscreenIds = key; log('fullscreen displays:', key || 'none'); applyLayout(busy); }
  if (paused) return;
  send('windows', list.map((w) => ({ id: w.id, x: w.x, y: w.y, w: w.w, h: w.h, perch: w.perch })));
}

let peakPhase = 0;
let peak = 0;
let lastSig = '';
let lastTickSent = 0;
function tick() {
  if (!overlay || paused || !rendererReady) return;
  const p = screen.getCursorScreenPoint();
  let down = false;
  const ws = [];
  if (win32) {
    try { down = win32.mouseDown(); } catch (e) { /* ignore */ }
    for (const id of trackIds) {
      const r = win32.rectOf(id);
      if (r) { const d = dipRect(r); ws.push({ id, x: d.x, y: d.y, w: d.w, h: d.h }); }
    }
    if (!rawKeys) {
      // fallback: "something was pressed, the pointer did not move, no button is down" = a key
      const t = win32.lastInputTick();
      if (t !== lastInput) { if (lastInput && p.x === lastCursor.x && p.y === lastCursor.y && !down) keyCount += 1; lastInput = t; }
    }
    if (state.settings.music && (peakPhase++ & 1) === 0) {
      if (!meter) meter = new win32.Meter();
      peak = meter.peak();
    } else if (!state.settings.music) peak = 0;
  }
  const moved = p.x !== lastCursor.x || p.y !== lastCursor.y;
  lastCursor = p;
  const k = Math.floor(keyCount);
  keyCount -= k;
  // only talk to the page when something changed (or four times a second regardless)
  const sig = (down ? 1 : 0) + '|' + ws.map((w) => w.id + ':' + w.x + ',' + w.y + ',' + w.w + ',' + w.h).join(';') + '|' + Math.round(peak * 50);
  const now = Date.now();
  if (!moved && !k && sig === lastSig && now - lastTickSent < 250) return;
  lastSig = sig;
  lastTickSent = now;
  send('tick', { x: p.x, y: p.y, d: down, k, ws, p: peak });
}

// ------------------------------------------------------------ menus
const fmtMin = (m) => (m >= 120 && m % 60 === 0 ? m / 60 + ' hours' : m === 60 ? '1 hour' : m === 1 ? '1 minute' : m + ' minutes');
const fmtLeft = (until) => {
  const m = Math.max(0, Math.ceil((until - Date.now()) / 60000));
  return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min left' : m + ' min left';
};
function setSetting(k, v) {
  state.settings[k] = v;
  saveState();
  command('settings', state.settings);
  if (k === 'autostart') applyAutostart();
  if (k === 'hotkey') applyHotkey();
  pushTimers();
}
function applyAutostart() {
  try {
    app.setLoginItemSettings({
      openAtLogin: !!state.settings.autostart,
      path: process.execPath,
      args: app.isPackaged ? [] : [path.resolve(app.getAppPath())],
    });
  } catch (e) { log('autostart failed', e.message); }
}
function applyHotkey() {
  globalShortcut.unregisterAll();
  const hk = state.settings.hotkey;
  if (!hk) return;
  try { if (!globalShortcut.register(hk, () => command('call'))) log('hotkey busy:', hk); } catch (e) { log('hotkey failed', e.message); }
}

// --- timer, quiet time, pomodoro, quiet hours
const MAXMIN = 24 * 60;
const minutes = (v) => { v = Math.round(+v); return Number.isFinite(v) && v >= 1 ? Math.min(v, MAXMIN) : 0; };
// setTimeout cannot be trusted across sleep, so long waits are re-checked against the clock
function at(until, fn) {
  const h = { id: null, until };
  const go = () => {
    const left = until - Date.now();
    if (left <= 0) fn(); else h.id = setTimeout(go, Math.min(left, 30000));
  };
  go();
  return h;
}
const cancel = (h) => { if (h) clearTimeout(h.id); };
function startTimer(min, text) {
  min = minutes(min);
  if (!min) return;
  cancel(timer && timer.handle);
  // the menu's ready-made times say "Time's up!"; the timer window can give its own message
  const msg = cleanText(text, 60) || "Time's up!";
  if (text !== undefined) { state.settings.timerText = msg; saveState(); }
  const until = Date.now() + min * 60000;
  timer = { minutes: min, until, text: msg };
  timer.handle = at(until, () => {
    const t = timer;
    timer = null;
    command('announce', { text: t.text, repeat: 3 });
    if (state.settings.timerRepeat) setTimeout(() => { if (!timer) startTimer(t.minutes, t.text === "Time's up!" ? undefined : t.text); }, 50);
    pushTimers();
  });
  pushTimers();
}
function cancelTimer() { cancel(timer && timer.handle); timer = null; pushTimers(); }
// min = 0 means "until I end it"
function startQuiet(min, why) {
  cancel(quiet && quiet.handle);
  min = minutes(min);
  const until = min ? Date.now() + min * 60000 : Date.now() + 400 * 86400000;
  quiet = { until, open: !min, why: why || 'manual' };
  if (min) {
    quiet.handle = at(until, () => {
      const q = quiet;
      quiet = null;
      command('quiet', { until: 0 });
      if (q.why === 'manual' && state.settings.quietAnnounce !== false) command('announce', { text: 'Break time!', repeat: 2 });
      pushTimers();
    });
  }
  command('quiet', { until });
  pushTimers();
}
function endQuiet() {
  if (quiet && quiet.why === 'hours') quietSkip = hoursEnd();      // do not start it again this night
  cancel(quiet && quiet.handle);
  quiet = null;
  command('quiet', { until: 0 });
  pushTimers();
}
// pomodoro: quiet while you focus, a call when the break starts and when it ends
function startPomodoro(focus, rest) {
  focus = minutes(focus) || 25;
  rest = minutes(rest) || 5;
  stopPomodoro(true);
  state.settings.pomoFocus = focus;
  state.settings.pomoBreak = rest;
  saveState();
  pomo = { focus, rest, phase: 'focus', until: 0, round: 1, handle: null };
  const phase = (name) => {
    pomo.phase = name;
    pomo.until = Date.now() + (name === 'focus' ? focus : rest) * 60000;
    if (name === 'focus') { cancel(quiet && quiet.handle); quiet = { until: pomo.until, why: 'pomodoro' }; command('quiet', { until: pomo.until }); }
    pomo.handle = at(pomo.until, () => {
      if (!pomo) return;
      if (pomo.phase === 'focus') {
        quiet = null;
        command('quiet', { until: 0 });
        command('announce', { text: 'Break time!', repeat: 2 });
        phase('break');
      } else {
        pomo.round += 1;
        command('announce', { text: 'Back to work!', repeat: 2 });
        setTimeout(() => { if (pomo && pomo.phase === 'break') phase('focus'); pushTimers(); }, 9000);   // let him finish saying it
      }
      pushTimers();
    });
  };
  phase('focus');
  pushTimers();
}
function stopPomodoro(silent) {
  if (!pomo) return;
  cancel(pomo.handle);
  const wasFocus = pomo.phase === 'focus';
  pomo = null;
  if (wasFocus && quiet && quiet.why === 'pomodoro') { quiet = null; command('quiet', { until: 0 }); }
  if (!silent) pushTimers();
}
// quiet hours: the same time every day
const hm = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
function hoursEnd() {
  // when the current quiet-hours stretch ends (0 = we are not in one)
  const st = state.settings;
  const a = hm(st.quietFrom);
  const b = hm(st.quietTo);
  if (!st.quietHours || a === null || b === null || a === b) return 0;
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  const inside = a < b ? cur >= a && cur < b : cur >= a || cur < b;
  if (!inside) return 0;
  const end = new Date(now);
  end.setHours(Math.floor(b / 60), b % 60, 0, 0);
  if (end <= now) end.setDate(end.getDate() + 1);
  return end.getTime();
}
function checkQuietHours() {
  const end = hoursEnd();
  if (end && !quiet && !pomo && Date.now() > quietSkip) {
    cancel(quiet && quiet.handle);
    quiet = { until: end, why: 'hours' };
    quiet.handle = at(end, () => { quiet = null; command('quiet', { until: 0 }); pushTimers(); });
    command('quiet', { until: end });
    pushTimers();
  } else if (!end && quiet && quiet.why === 'hours') {
    cancel(quiet.handle);
    quiet = null;
    command('quiet', { until: 0 });
    pushTimers();
  }
}
const timerState = () => ({
  timer: timer ? { until: timer.until, minutes: timer.minutes, text: timer.text } : null,
  quiet: quiet ? { until: quiet.until, open: !!quiet.open, why: quiet.why } : null,
  pomo: pomo ? { phase: pomo.phase, until: pomo.until, round: pomo.round, focus: pomo.focus, rest: pomo.rest } : null,
  settings: {
    timerRepeat: !!state.settings.timerRepeat, timerText: state.settings.timerText, quietAnnounce: state.settings.quietAnnounce !== false,
    quietHours: !!state.settings.quietHours, quietFrom: state.settings.quietFrom, quietTo: state.settings.quietTo,
    pomoFocus: state.settings.pomoFocus, pomoBreak: state.settings.pomoBreak,
  },
});
function pushTimers() { if (timerWin && !timerWin.isDestroyed()) timerWin.webContents.send('state', timerState()); }

// --- the flock
function setFlock(id, on) {
  if (!SP[id]) return;
  let fl = state.flock.filter((q) => q !== id);
  if (on) { fl.push(id); if (fl.length > 2) fl = fl.slice(-2); }      // a third bird takes the place of the one out longest
  if (!fl.length) fl = [id];                                         // somebody has to stay
  state.flock = fl;
  saveState();
  command('flock', { flock: state.flock, birds: state.birds });
  if (tray) tray.setToolTip(joinNames(flockNames()));
  pushBirds();
}
function setCall(id, value) {
  if (!SP[id]) return;
  const n = (calls[id] || []).length;
  state.birds[id].call = typeof value === 'number' && value >= 0 && value < n ? Math.floor(value) : value === 'none' ? 'none' : 'mix';
  saveState();
  command('birds', state.birds);
  pushBirds();
}
function hear(id, index) {
  const n = (calls[id] || []).length;
  if (SP[id] && Number.isInteger(index) && index >= 0 && index < n) command('hear', { id, index });
}

function buildMenu(birdId) {
  const st = state.settings;
  const days = Math.max(1, Math.ceil((Date.now() - (state.stats.born || Date.now())) / 86400000));
  const check = (label, key) => ({ label, type: 'checkbox', checked: !!st[key] && st[key] !== false, click: (mi) => setSetting(key, mi.checked) });
  const radio = (label, key, value) => ({ label, type: 'radio', checked: st[key] === value, click: () => setSetting(key, value) });
  const one = birdId && state.flock.includes(birdId) ? birdId : state.flock.length === 1 ? state.flock[0] : null;
  const who = one ? { id: one } : undefined;
  const him = one ? 'him' : 'them';
  const title = one && birdId ? `${state.birds[one].name}  ·  ${SP[one].label}` : `${joinNames(flockNames())}  ·  day ${days}`;
  const tell = (label, name) => ({ label, click: () => command(name, who) });
  const callMenu = (sp) => {
    const list = calls[sp.id] || [];
    const cur = state.birds[sp.id].call;
    return {
      label: `${state.birds[sp.id].name} (${sp.label})`, submenu: [
        { label: 'Mix them up', type: 'radio', checked: cur === 'mix', enabled: list.length > 0, click: () => setCall(sp.id, 'mix') },
        ...list.map((c, i) => ({ label: c.label, type: 'radio', checked: cur === i, click: () => { setCall(sp.id, i); hear(sp.id, i); } })),
        { label: 'Cartoon squawk (no recording)', type: 'radio', checked: cur === 'none' || (!list.length && cur === 'mix'), click: () => setCall(sp.id, 'none') },
      ],
    };
  };
  const pomoLabel = pomo ? `Pomodoro: ${pomo.phase === 'focus' ? 'focus' : 'break'}, ${fmtLeft(pomo.until)}` : 'Pomodoro';
  const quietLabel = !quiet ? 'Quiet time' : quiet.open ? 'Quiet time (on)' : `Quiet time (${fmtLeft(quiet.until)})`;
  return Menu.buildFromTemplate([
    { label: title, enabled: false },
    { type: 'separator' },
    { label: cageOpen ? 'Close the cage' : 'Open the cage', click: () => command('cage', !cageOpen) },
    { label: `Call ${him} here`, accelerator: st.hotkey || undefined, registerAccelerator: false, click: () => command('call', who) },
    { label: 'Give a treat', submenu: [
      { label: 'Sunflower seed', click: () => command('treat', 'seed') },
      { label: 'Peanut', click: () => command('treat', 'peanut') },
      { label: 'Berry', click: () => command('treat', 'berry') },
    ] },
    { label: `Tell ${him} to`, submenu: [
      tell('Dance', 'dance'), tell('Sing', 'sing'), tell('Fly a lap', 'lap'), tell('Say something', 'speak'), tell('Scream', 'scream'),
      tell('Go back to the cage', 'home'), tell('Take a nap', 'nap'), tell('Grab my cursor', 'steal'),
    ] },
    { type: 'separator' },
    { label: 'Birds', submenu: [
      ...SPECIES.map((sp) => ({
        label: `${state.birds[sp.id].name}  —  ${sp.label}`, type: 'checkbox', checked: state.flock.includes(sp.id),
        click: (mi) => setFlock(sp.id, mi.checked),
      })),
      { type: 'separator' },
      { label: 'Up to two at a time', enabled: false },
    ] },
    { label: 'Names, words && calls…', click: () => openBirds(one) },
    { label: timer ? `Timer (${fmtLeft(timer.until)})` : 'Timer', submenu: [
      ...[1, 3, 5, 10, 15, 20, 25, 30, 45, 60, 90, 120].map((m) => ({ label: fmtMin(m), click: () => startTimer(m) })),
      { type: 'separator' },
      { label: 'Custom time and message…', click: openTimers },
      check('Repeat when it ends', 'timerRepeat'),
      { label: 'Cancel timer', enabled: !!timer, click: cancelTimer },
    ] },
    { label: quietLabel, submenu: [
      ...[15, 25, 30, 45, 50, 60, 90, 120, 180].map((m) => ({ label: fmtMin(m), click: () => { stopPomodoro(true); startQuiet(m); } })),
      { label: 'Until I end it', click: () => { stopPomodoro(true); startQuiet(0); } },
      { type: 'separator' },
      { label: 'Custom, and quiet hours every day…', click: openTimers },
      check('Call me when it ends', 'quietAnnounce'),
      { label: 'End quiet time', enabled: !!quiet && !pomo, click: endQuiet },
    ] },
    { label: pomoLabel, submenu: [
      { label: '25 min focus  /  5 min break', click: () => startPomodoro(25, 5) },
      { label: '50 min focus  /  10 min break', click: () => startPomodoro(50, 10) },
      { label: '90 min focus  /  20 min break', click: () => startPomodoro(90, 20) },
      { label: 'Custom…', click: openTimers },
      { type: 'separator' },
      { label: 'Stop', enabled: !!pomo, click: () => stopPomodoro() },
    ] },
    { type: 'separator' },
    { label: 'Settings', submenu: [
      check('Sounds', 'sound'),
      { label: 'Volume', submenu: [radio('Low', 'volume', 0.2), radio('Medium', 'volume', 0.4), radio('High', 'volume', 0.75)] },
      check('Show the words they know', 'words'),
      { label: 'Screams', submenu: [radio('Never', 'screams', 'never'), radio('Now and then', 'screams', 'rare'), radio('Often', 'screams', 'often')] },
      { label: 'Which scream', submenu: SPECIES.map(callMenu) },
      { type: 'separator' },
      check('Bob along to my typing', 'typingBob'),
      check('Dance when music plays', 'music'),
      check('Cursor mischief', 'mischief'),
      check('Come when I whistle (uses microphone)', 'whistle'),
      { type: 'separator' },
      { label: 'Size', submenu: [radio('Small', 'size', 'small'), radio('Medium', 'size', 'medium'), radio('Large', 'size', 'large')] },
      check('Keep the cage behind my windows', 'cageBehind'),
      check('Start with Windows', 'autostart'),
    ] },
    { label: 'About', click: about },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } },
  ]);
}
function about() {
  const s = state.stats;
  const born = new Date(s.born || Date.now()).toLocaleDateString();
  const lines = state.flock.map((id) => `${state.birds[id].name} the ${SP[id].label.toLowerCase()} knows ${state.birds[id].words.length} word${state.birds[id].words.length === 1 ? '' : 's'}.`);
  const recorded = Object.values(calls).some((l) => l.length);
  dialog.showMessageBox({
    type: 'none', title: 'About ba8ba8an', icon: iconImage(), buttons: recorded ? ['OK', 'Sound credits'] : ['OK'], defaultId: 0, cancelId: 0, noLink: true,
    message: joinNames(flockNames()),
    detail: [
      `With you since ${born}.`,
      ...lines,
      `Flights: ${s.flights || 0}   Treats: ${s.treats || 0}   Head scratches: ${s.pets || 0}`,
      `Cursor heists: ${s.heists || 0}   Times they came when called: ${s.calls || 0}`,
      '',
      'ba8ba8an ' + app.getVersion() + ' — a small original desktop companion.',
      'They notice that you type, never what you type. Nothing leaves this PC.',
      recorded ? 'The recorded calls are by wildlife recordists who share their work under free licences.' : '',
    ].join('\n'),
  }).then((r) => { if (r.response === 1) openCredits(); }).catch(() => {});
}
// the credits ship inside the app's archive, which Notepad cannot open: put a copy beside the settings and show that
function openCredits() {
  try {
    const out = path.join(dataDir, 'Sound credits.txt');
    fs.writeFileSync(out, fs.readFileSync(path.join(__dirname, 'assets', 'calls', 'CREDITS.txt')));
    shell.openPath(out);
    return out;
  } catch (e) { log('credits', e.message); return null; }
}
let iconCache = null;
function iconImage() {
  if (!iconCache) iconCache = nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png'));
  return iconCache;
}
function createTray() {
  const img = nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png'));
  tray = new Tray(img.isEmpty() ? iconImage() : img);
  tray.setToolTip(joinNames(flockNames()));
  tray.on('click', () => openBirds());          // a click on the tray icon opens the Birds window
  tray.on('right-click', () => tray.popUpContextMenu(buildMenu()));
}

function smallWindow(file, preload, opts) {
  // sized for its content, but never taller than the screen (then the page scrolls)
  opts.height = Math.min(opts.height, screen.getPrimaryDisplay().workAreaSize.height - 56);
  const w = new BrowserWindow(Object.assign({
    useContentSize: true, resizable: false, minimizable: false, maximizable: false, fullscreenable: false,
    icon: iconImage(), autoHideMenuBar: true, backgroundColor: '#f6f3ea', show: false,
    webPreferences: { preload: path.join(__dirname, preload), contextIsolation: true, nodeIntegration: false, sandbox: true },
  }, opts));
  w.setMenu(null);
  w.loadFile(path.join(__dirname, 'renderer', file));
  w.once('ready-to-show', () => w.show());
  w.webContents.on('console-message', (_e, level, message) => { if (level >= 2 || DEV) log(file + ':', message); });
  return w;
}
function openBirds(id) {
  if (id && SP[id]) birdsTab = id;
  if (birdsWin && !birdsWin.isDestroyed()) { birdsWin.focus(); pushBirds(); return; }
  birdsWin = smallWindow('birds.html', 'birds-preload.js', { width: 520, height: 1010, title: 'ba8ba8an — birds' });
  birdsWin.on('closed', () => { birdsWin = null; });
}
function openTimers() {
  if (timerWin && !timerWin.isDestroyed()) { timerWin.focus(); return; }
  timerWin = smallWindow('timer.html', 'timer-preload.js', { width: 500, height: 850, title: 'ba8ba8an — timer and quiet time' });
  timerWin.on('closed', () => { timerWin = null; });
}
const birdsState = () => ({
  species: SPECIES.map((s) => ({ id: s.id, label: s.label })), birds: state.birds, flock: state.flock, calls, tab: birdsTab,
  screams: state.settings.screams, words: state.settings.words !== false,
});
function pushBirds() { if (birdsWin && !birdsWin.isDestroyed()) birdsWin.webContents.send('state', birdsState()); }

// ------------------------------------------------------------ ipc
function wireIpc() {
  const fromOverlay = (e) => overlay && !overlay.isDestroyed() && e.sender === overlay.webContents;
  ipcMain.on('ready', (e) => {
    if (!fromOverlay(e)) return;
    rendererReady = true;
    cageOpen = false;                     // the page always starts with the door shut
    sendInit();
    pollWindows();
    if (quiet) command('quiet', { until: quiet.until });
  });
  ipcMain.on('interactive', (e, v) => { if (fromOverlay(e)) overlay.setIgnoreMouseEvents(!v, { forward: true }); });
  ipcMain.on('cursor', (e, x, y) => {
    if (!fromOverlay(e) || !win32 || paused) return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    try {
      const p = screen.dipToScreenPoint ? screen.dipToScreenPoint({ x: Math.round(x), y: Math.round(y) }) : { x, y };
      win32.setCursor(p.x, p.y);
    } catch (err) { /* ignore */ }
  });
  ipcMain.on('track', (e, ids) => {
    if (!fromOverlay(e)) return;
    trackIds = (Array.isArray(ids) ? ids : [ids]).filter((id) => typeof id === 'number').slice(0, 2);
  });
  ipcMain.on('menu', (e, id) => { if (fromOverlay(e) && tray) tray.popUpContextMenu(buildMenu(typeof id === 'string' ? id : null)); });
  ipcMain.on('cage', (e, open) => { if (fromOverlay(e)) cageOpen = !!open; });
  ipcMain.on('save', (e, patch) => {
    if (!fromOverlay(e) || !patch) return;
    if (patch.introDone) { state.firstRunDone = true; state.cageHintDone = true; }
    if (patch.stats) state.stats = Object.assign({}, state.stats, patch.stats);
    if (patch.moods && typeof patch.moods === 'object') for (const id of Object.keys(patch.moods)) if (SP[id]) state.moods[id] = patch.moods[id];
    saveState();
  });
  ipcMain.on('setting', (e, k, v) => { if (fromOverlay(e) && k === 'cageX' && Number.isFinite(v)) { state.settings.cageX = v; saveState(); } });
  ipcMain.on('log', (_e, m) => log('page:', m));
  ipcMain.on('mic-failed', () => {
    setSetting('whistle', false);
    dialog.showMessageBox({ type: 'info', title: 'ba8ba8an', message: 'The microphone could not be opened.', detail: 'Check Windows Settings → Privacy & security → Microphone → "Let desktop apps access your microphone", then turn the whistle option on again.' }).catch(() => {});
  });

  // the Birds window: names, the words each bird knows, which call it makes, who is out
  const fromBirds = (e) => birdsWin && !birdsWin.isDestroyed() && e.sender === birdsWin.webContents;
  const birdsDone = () => { mergeCalls(); saveState(); command('calls', calls); command('birds', state.birds); if (tray) tray.setToolTip(joinNames(flockNames())); return birdsState(); };
  ipcMain.handle('birds:get', (e) => (fromBirds(e) ? birdsState() : null));
  ipcMain.handle('birds:tab', (e, id) => { if (fromBirds(e) && SP[id]) birdsTab = id; return null; });
  ipcMain.handle('birds:name', (e, id, name) => {
    if (!fromBirds(e) || !SP[id]) return null;
    name = cleanText(name, 24);
    if (name && name !== state.birds[id].name) {
      // a bird that says its own name says the new one
      for (const w of state.birds[id].words) if (w.text === state.birds[id].name) w.text = name;
      state.birds[id].name = name;
    }
    return birdsDone();
  });
  ipcMain.handle('birds:addWord', (e, id, text) => {
    if (!fromBirds(e) || !SP[id]) return null;
    text = cleanText(text, 40);
    const ws = state.birds[id].words;
    if (!text) return birdsState();
    const had = ws.some((q) => q.text.toLowerCase() === text.toLowerCase());
    if (!had) { ws.push({ text }); if (ws.length > 60) ws.shift(); }
    const r = birdsDone();
    command('learn', { id, text });           // he knows it straight away, and says it once to show you
    return r;
  });
  ipcMain.handle('birds:removeWord', (e, id, text) => {
    if (!fromBirds(e) || !SP[id]) return null;
    state.birds[id].words = state.birds[id].words.filter((q) => q.text !== text);
    return birdsDone();
  });
  ipcMain.handle('birds:call', (e, id, value) => { if (fromBirds(e)) setCall(id, value); return fromBirds(e) ? birdsState() : null; });
  ipcMain.handle('birds:addCall', async (e, id) => { if (!fromBirds(e)) return null; await addMyCall(id); return birdsState(); });
  ipcMain.handle('birds:removeCall', (e, id, index) => { if (!fromBirds(e)) return null; removeMyCall(id, index); return birdsState(); });
  ipcMain.handle('birds:wordSound', async (e, id, text, value) => {
    if (!fromBirds(e)) return null;
    if (value === 'new') await addMyCall(id, String(text)); else setWordSound(id, String(text), value);
    return birdsState();
  });
  ipcMain.handle('birds:hear', (e, id, index) => { if (fromBirds(e)) hear(id, index); return null; });
  ipcMain.handle('birds:flock', (e, id, on) => { if (fromBirds(e)) setFlock(id, !!on); return fromBirds(e) ? birdsState() : null; });
  ipcMain.handle('birds:setting', (e, k, v) => {
    if (!fromBirds(e)) return null;
    if (k === 'screams' && ['never', 'rare', 'often'].includes(v)) setSetting(k, v);
    if (k === 'words') setSetting(k, !!v);
    return birdsState();
  });

  // the Timer window
  const fromTimer = (e) => timerWin && !timerWin.isDestroyed() && e.sender === timerWin.webContents;
  ipcMain.handle('timer:get', (e) => (fromTimer(e) ? timerState() : null));
  ipcMain.handle('timer:do', (e, what, a, b) => {
    if (!fromTimer(e)) return null;
    switch (what) {
      case 'timer': startTimer(a, b); break;
      case 'cancelTimer': cancelTimer(); break;
      case 'quiet': if (pomo) stopPomodoro(true); startQuiet(a); break;
      case 'endQuiet': if (pomo) stopPomodoro(); else endQuiet(); break;
      case 'pomodoro': startPomodoro(a, b); break;
      case 'stopPomodoro': stopPomodoro(); break;
      case 'set':
        if (['timerRepeat', 'quietAnnounce', 'quietHours'].includes(a)) setSetting(a, !!b);
        else if ((a === 'quietFrom' || a === 'quietTo') && hm(b) !== null) setSetting(a, String(b));
        quietSkip = 0;
        checkQuietHours();
        break;
      default: break;
    }
    return timerState();
  });
}

// ------------------------------------------------------------ remote control for testing (only with --dev)
function devControl() {
  const ctl = path.join(dataDir, 'ctl.json');
  const out = path.join(dataDir, 'dev-out');
  fs.mkdirSync(out, { recursive: true });
  const { execFile } = require('child_process');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // the test helpers are not packaged: a packaged build run from <project>/dist/<name>/ finds them in <project>/tools
  const toolsDir = app.isPackaged ? path.resolve(path.dirname(process.execPath), '..', '..', 'tools') : path.join(__dirname, 'tools');
  const ps = (file, args) => new Promise((r) => execFile('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(toolsDir, file), ...args.map(String)], { windowsHide: true }, () => r()));
  let busyCtl = false;
  const run = async (c) => {
      if (c.cmd === 'script') { for (const st of c.steps) await run(st); }
      else if (c.cmd === 'wait') await sleep(c.ms);
      else if (c.cmd === 'main') {
        // eslint-disable-next-line no-eval
        const r = await eval(c.code);
        fs.writeFileSync(path.join(out, (c.name || 'main') + '.json'), JSON.stringify(r === undefined ? null : r, null, 1));
      }
      else if (c.cmd === 'cpu') {
        // CPU use of each of our processes over c.ms, as a share of one core
        const a = app.getAppMetrics(); await sleep(c.ms); const b = app.getAppMetrics();
        void a;
        fs.writeFileSync(path.join(out, (c.name || 'cpu') + '.json'), JSON.stringify(b.map((m) => [m.type + (m.name ? ':' + m.name : ''), +(m.cpu.percentCPUUsage * require('os').cpus().length).toFixed(1)])));
      }
      else if (c.cmd === 'input') { const pr = ps('input.ps1', c.args); if (!c.nowait) await pr; }
      else if (c.cmd === 'grab') await ps('grab.ps1', [c.x, c.y, c.w, c.h, path.join(out, c.name + '.png')]);
      else if (c.cmd === 'inputBird' || c.cmd === 'grabBird' || c.cmd === 'dragBird') {
        // act on / photograph wherever a bird currently is (dx, dy in bird units from his feet; c.bird = 0 or 1)
        const b = await overlay.webContents.executeJavaScript(`(() => { const a = K.app.actors[${c.bird | 0}] || K.app.actors[0], S = K.app.S; return { x: a.brain.x + S.bounds.x, y: a.brain.y + S.bounds.y, s: a.s, f: a.brain.facing }; })()`);
        const x = Math.round(b.x + (c.dx || 0) * b.s * (c.facing ? b.f : 1));
        const y = Math.round(b.y + (c.dy || 0) * b.s);
        if (c.cmd === 'inputBird') await ps('input.ps1', [c.action, x, y]);
        else if (c.cmd === 'dragBird') await ps('input.ps1', ['drag', x, y, c.tx, c.ty, c.ms || 1200, c.hold || 0]);
        else await ps('grab.ps1', [x - c.w / 2, y - c.h / 2, c.w, c.h, path.join(out, c.name + '.png')]);
      }
      else if (c.cmd === 'inputCage' || c.cmd === 'grabCage') {
        // the cage: dx, dy in pixels from the middle of its floor
        const g = await overlay.webContents.executeJavaScript('(() => { const c = K.app.cage, S = K.app.S; return { x: c.cx + S.bounds.x, y: c.floor + S.bounds.y, h: c.box ? c.box.h : 200 }; })()');
        const x = Math.round(g.x + (c.dx || 0));
        const y = Math.round(g.y + (c.dy === undefined ? -g.h * 0.75 : c.dy));
        if (c.cmd === 'inputCage') { if (c.action === 'drag') await ps('input.ps1', ['drag', x, y, x + (c.by || 0), y, c.ms || 900, 0]); else await ps('input.ps1', [c.action, x, y]); }
        else await ps('grab.ps1', [x - c.w / 2, Math.round(g.y - c.h + (c.below || 40)), c.w, c.h, path.join(out, c.name + '.png')]);
      }
      else if (c.cmd === 'winEval') {
        // run something in the Birds or the Timer window
        if (c.win === 'timer') openTimers(); else openBirds(c.tab);
        await sleep(c.wait || 1500);
        const w = c.win === 'timer' ? timerWin : birdsWin;
        const r = await w.webContents.executeJavaScript(c.code);
        if (c.shot) { await sleep(300); fs.writeFileSync(path.join(out, c.shot + '.png'), (await w.webContents.capturePage()).toPNG()); }
        fs.writeFileSync(path.join(out, (c.name || 'win') + '.json'), JSON.stringify(r === undefined ? null : r, null, 1));
        if (c.close && w && !w.isDestroyed()) w.close();
      }
      else if (c.cmd === 'command') command(c.name, c.data);
      else if (c.cmd === 'capture') {
        const img = await overlay.webContents.capturePage(c.rect || undefined);
        fs.writeFileSync(path.join(out, (c.name || 'shot') + '.png'), img.toPNG());
      } else if (c.cmd === 'dump') {
        const page = await overlay.webContents.executeJavaScript(`(() => { const S = K.app.S, c = K.app.cage; return {
          birds: K.app.actors.map((a) => { const b = a.brain; return { id: a.id, name: b.bird.name, words: b.bird.words.length, s: a.s, act: b.actName, mode: b.mode, caged: b.caged, x: b.x, y: b.y, facing: b.facing, perch: b.perch, mood: b.mood, typing: b.typing, sleeping: b.sleeping, quietFor: Math.round((b.quietUntil - S.vnow) / 1000), trace: b.trace.slice(-25) }; }),
          cage: { open: c.open, door: c.door, cx: c.cx, floor: c.floor, box: c.box, perch: c.perch },
          perches: S.perches.map(p => ({ id: p.id, kind: p.kind, y: p.y, x1: p.x1, x2: p.x2 })), cursor: S.cursor, idle: S.userIdle, music: S.music, peak: S.peak,
          interactive: S.interactive, treat: S.treat && S.treat.state, calls: Object.fromEntries(Object.entries(S.calls).map(([k, v]) => [k, v.length])),
          settings: S.state.settings, dpr: devicePixelRatio, inner: [innerWidth, innerHeight] }; })()`);
        fs.writeFileSync(path.join(out, (c.name || 'dump') + '.json'), JSON.stringify({
          layout, paused, rawKeys, trackIds, cageOpen, flock: state.flock, timers: timerState(), keyCountPending: keyCount, keysSeen, peak, meterOpen: !!(meter && meter.meter), meterError: meter && meter.lastError, fullscreenIds,
          overlayBounds: overlay.getBounds(), visible: overlay.isVisible(), onTop: overlay.isAlwaysOnTop(),
          windows: lastWindows.map((w) => ({ cls: w.cls, x: w.x, y: w.y, w: w.w, h: w.h, perch: w.perch, covers: w.covers, flags: w.flags })),
          page,
        }, null, 1));
      } else if (c.cmd === 'eval') {
        const r = await overlay.webContents.executeJavaScript(c.code);
        fs.writeFileSync(path.join(out, (c.name || 'eval') + '.json'), JSON.stringify(r === undefined ? null : r, null, 1));
      } else if (c.cmd === 'menu') {
        fs.writeFileSync(path.join(out, 'menu.json'), JSON.stringify(buildMenu().items.map((i) => i.label + (i.submenu ? ' > ' + i.submenu.items.map((s) => s.label).join(' | ') : '')), null, 1));
      } else if (c.cmd === 'timer') startTimer(c.minutes, c.text);
      else if (c.cmd === 'quietFor') startQuiet(c.minutes);
      else if (c.cmd === 'birds') openBirds(c.tab);
      else if (c.cmd === 'quit') { app.isQuitting = true; app.quit(); }
  };
  setInterval(async () => {
    if (busyCtl) return;
    let c;
    try { c = JSON.parse(fs.readFileSync(ctl, 'utf8')); fs.unlinkSync(ctl); } catch (e) { return; }
    busyCtl = true;
    try {
      await run(c);
      fs.writeFileSync(path.join(out, 'last.txt'), 'ok ' + c.cmd + ' ' + Date.now());
    } catch (e) {
      fs.writeFileSync(path.join(out, 'last.txt'), 'error ' + c.cmd + ' ' + String(e && e.stack || e));
    }
    busyCtl = false;
  }, 400);
}

// ------------------------------------------------------------ start
app.on('second-instance', () => command('call'));
app.on('window-all-closed', () => { /* keep running in the tray */ });
app.on('before-quit', () => { command('saveNow'); try { fs.writeFileSync(stateFile, JSON.stringify(state, null, 1)); } catch (e) { /* ignore */ } });

// ------------------------------------------------------------ updates
// An installed copy keeps itself up to date from the GitHub releases: it downloads only
// the parts of the installer that changed, then restarts into the new version at a
// moment when the cage is shut (or installs it when the app is quit).
function watchForUpdates() {
  if (!app.isPackaged || DEV) return;
  // only a copy put there by the installer (it leaves its uninstaller next to the exe)
  if (!fs.existsSync(path.join(path.dirname(process.execPath), 'Uninstall ba8ba8an.exe'))) return;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.logger = { info: (m) => log('update:', m), warn: (m) => log('update warn:', m), error: (m) => log('update error:', m), debug() {} };
    autoUpdater.on('error', (e) => log('update failed:', e && e.message));
    autoUpdater.on('update-downloaded', (i) => {
      log('update ready:', i && i.version);
      const t = setInterval(() => {
        if (cageOpen || paused) return;            // not while the birds are out
        clearInterval(t);
        log('restarting into', i && i.version);
        saveState();
        try { autoUpdater.quitAndInstall(true, true); } catch (e) { log('update install failed:', e.message); }
      }, 20000);
    });
    const look = () => autoUpdater.checkForUpdates().catch((e) => log('update check failed:', e && e.message));
    setTimeout(look, 15000);
    setInterval(look, 6 * 3600 * 1000);
  } catch (e) { log('no updater:', e.message); }
}

app.whenReady().then(() => {
  loadState();
  watchForUpdates();
  loadCalls();
  log('--- start', app.getVersion(), 'electron', process.versions.electron, DEV ? 'dev' : '');
  // this app has no business on the network: refuse every request that is not a local file
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_d, cb) => cb({ cancel: true }));
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media' && overlay && wc === overlay.webContents && !!state.settings.whistle));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => perm === 'media' && !!overlay && wc === overlay.webContents && !!state.settings.whistle);
  wireIpc();
  createOverlay();
  createTray();
  applyHotkey();
  setInterval(tick, 16);
  setInterval(pollWindows, 200);
  setInterval(checkQuietHours, 20000);
  checkQuietHours();
  setInterval(() => {
    if (!overlay) return;
    let idle = 0;
    try { idle = powerMonitor.getSystemIdleTime(); } catch (e) { /* ignore */ }
    send('status', { idle, paused });
    if (!paused && overlay.isVisible() && !overlay.isAlwaysOnTop()) overlay.setAlwaysOnTop(true, 'screen-saver');
  }, 1000);
  const relayout = () => { fullscreenIds = '?'; pollWindows(); if (!win32) applyLayout(new Set()); };
  screen.on('display-added', relayout);
  screen.on('display-removed', relayout);
  screen.on('display-metrics-changed', relayout);
  powerMonitor.on('resume', relayout);
  if (DEV) devControl();
});
