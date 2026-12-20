// Kasuku — the handful of Windows calls the app needs, made through koffi
// (a prebuilt FFI library, so nothing has to be compiled on this PC).
//
// What is read here: window rectangles and class names (never titles or
// contents), the pointer position, *that* a key was pressed (never which one),
// and the loudness of the speakers (never the audio itself).
'use strict';
const koffi = require('koffi');

const user32 = koffi.load('user32.dll');
const dwmapi = koffi.load('dwmapi.dll');
const ole32 = koffi.load('ole32.dll');
const kernel32 = koffi.load('kernel32.dll');

const RECT = koffi.struct('K_RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
const EnumProc = koffi.proto('bool __stdcall K_EnumProc(uintptr_t hwnd, intptr_t lParam)');
const RAWINPUTDEVICE = koffi.struct('K_RAWINPUTDEVICE', { usUsagePage: 'uint16_t', usUsage: 'uint16_t', dwFlags: 'uint32_t', hwndTarget: 'uintptr_t' });
const LASTINPUTINFO = koffi.struct('K_LASTINPUTINFO', { cbSize: 'uint32_t', dwTime: 'uint32_t' });
const GUID = koffi.struct('K_GUID', { Data1: 'uint32_t', Data2: 'uint16_t', Data3: 'uint16_t', Data4: koffi.array('uint8_t', 8) });

const EnumWindows = user32.func('bool __stdcall EnumWindows(K_EnumProc *cb, intptr_t lParam)');
const IsWindowVisible = user32.func('bool __stdcall IsWindowVisible(uintptr_t hwnd)');
const IsIconic = user32.func('bool __stdcall IsIconic(uintptr_t hwnd)');
const IsWindow = user32.func('bool __stdcall IsWindow(uintptr_t hwnd)');
const GetWindowRect = user32.func('bool __stdcall GetWindowRect(uintptr_t hwnd, _Out_ K_RECT *rect)');
const GetWindowLongPtrW = user32.func('intptr_t __stdcall GetWindowLongPtrW(uintptr_t hwnd, int index)');
const GetClassNameW = user32.func('int __stdcall GetClassNameW(uintptr_t hwnd, void *buf, int max)');
const GetWindowThreadProcessId = user32.func('uint32_t __stdcall GetWindowThreadProcessId(uintptr_t hwnd, _Out_ uint32_t *pid)');
const GetAsyncKeyState = user32.func('short __stdcall GetAsyncKeyState(int vk)');
const SetCursorPos = user32.func('bool __stdcall SetCursorPos(int x, int y)');
const GetLastInputInfo = user32.func('bool __stdcall GetLastInputInfo(_Inout_ K_LASTINPUTINFO *info)');
const RegisterRawInputDevices = user32.func('bool __stdcall RegisterRawInputDevices(K_RAWINPUTDEVICE *devs, uint32_t n, uint32_t size)');
const GetRawInputData = user32.func('uint32_t __stdcall GetRawInputData(uintptr_t hRaw, uint32_t cmd, void *data, _Inout_ uint32_t *size, uint32_t headerSize)');
const DwmGetRect = dwmapi.func('DwmGetWindowAttribute', 'long', ['uintptr_t', 'uint32_t', koffi.out(koffi.pointer(RECT)), 'uint32_t']);
const DwmGetInt = dwmapi.func('DwmGetWindowAttribute', 'long', ['uintptr_t', 'uint32_t', koffi.out(koffi.pointer('int')), 'uint32_t']);
const GetLastError = kernel32.func('uint32_t __stdcall GetLastError()');

const WS_EX_TOOLWINDOW = 0x80;
const WS_EX_TRANSPARENT = 0x20;
const WS_EX_LAYERED = 0x80000;
const WS_EX_NOACTIVATE = 0x08000000;
const WS_EX_APPWINDOW = 0x40000;
const WS_CAPTION = 0x00C00000;
const WS_THICKFRAME = 0x00040000;

const clsBuf = Buffer.alloc(260);
const num = (v) => (typeof v === 'bigint' ? Number(v & 0xffffffffn) : v);

// Top-level windows, front-most first. Rectangles are physical pixels.
function listWindows(ownPid) {
  const out = [];
  const cb = (hwnd) => {
    try {
      if (!IsWindowVisible(hwnd) || IsIconic(hwnd)) return true;
      const cloaked = [0];
      if (DwmGetInt(hwnd, 14, cloaked, 4) === 0 && cloaked[0]) return true;
      const r = {};
      if (DwmGetRect(hwnd, 9, r, 16) !== 0 && !GetWindowRect(hwnd, r)) return true;
      const w = r.right - r.left;
      const h = r.bottom - r.top;
      if (w < 24 || h < 24) return true;
      const n = GetClassNameW(hwnd, clsBuf, 128);
      const cls = n > 0 ? clsBuf.toString('utf16le', 0, n * 2) : '';
      const pid = [0];
      GetWindowThreadProcessId(hwnd, pid);
      const ex = num(GetWindowLongPtrW(hwnd, -20)) >>> 0;
      const st = num(GetWindowLongPtrW(hwnd, -16)) >>> 0;
      out.push({
        id: Number(hwnd), x: r.left, y: r.top, w, h, cls, own: pid[0] === ownPid,
        tool: !!(ex & WS_EX_TOOLWINDOW), ghost: !!(ex & WS_EX_TRANSPARENT),
        layered: !!(ex & WS_EX_LAYERED), noact: !!(ex & WS_EX_NOACTIVATE),
        framed: (st & WS_CAPTION) === WS_CAPTION || !!(st & WS_THICKFRAME) || !!(ex & WS_EX_APPWINDOW),
      });
    } catch (e) { /* a window vanished mid-walk */ }
    return true;
  };
  EnumWindows(cb, 0);
  return out;
}

function rectOf(id) {
  try {
    if (!IsWindow(id) || !IsWindowVisible(id) || IsIconic(id)) return null;
    const r = {};
    if (DwmGetRect(id, 9, r, 16) !== 0 && !GetWindowRect(id, r)) return null;
    return { x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top };
  } catch (e) { return null; }
}

const mouseDown = () => (GetAsyncKeyState(1) & 0x8000) !== 0 || (GetAsyncKeyState(2) & 0x8000) !== 0;
const setCursor = (x, y) => SetCursorPos(Math.round(x), Math.round(y));

function lastInputTick() {
  const li = { cbSize: 8, dwTime: 0 };
  return GetLastInputInfo(li) ? li.dwTime : 0;
}

// Ask Windows to tell `hwnd` whenever any key goes down, wherever the focus is.
// Only the keyboard "usage" is registered and only the up/down flag is read.
function registerKeyboard(hwnd) {
  const dev = { usUsagePage: 1, usUsage: 6, dwFlags: 0x100 /* RIDEV_INPUTSINK */, hwndTarget: hwnd };
  const ok = RegisterRawInputDevices([dev], 1, koffi.sizeof(RAWINPUTDEVICE));
  return ok ? null : 'RegisterRawInputDevices failed: ' + GetLastError();
}
const rawBuf = Buffer.alloc(64);
// true if this WM_INPUT is a key going down (false for key up / unknown)
function isKeyDown(lParam) {
  try {
    const size = [rawBuf.length];
    const got = GetRawInputData(lParam, 0x10000003 /* RID_INPUT */, rawBuf, size, 24);
    if (got === 0xffffffff || got < 28) return null;
    if (rawBuf.readUInt32LE(0) !== 1) return false;       // not a keyboard
    const flags = rawBuf.readUInt16LE(26);                // RAWKEYBOARD.Flags
    return (flags & 1) === 0;                             // RI_KEY_BREAK = key up
  } catch (e) { return null; }
}

// ---- speaker loudness, via the Core Audio peak meter (reads a level, not sound)
function guid(s) {
  const h = s.replace(/[{}-]/g, '');
  const d4 = [];
  for (let i = 16; i < 32; i += 2) d4.push(parseInt(h.slice(i, i + 2), 16));
  return { Data1: parseInt(h.slice(0, 8), 16), Data2: parseInt(h.slice(8, 12), 16), Data3: parseInt(h.slice(12, 16), 16), Data4: d4 };
}
const CLSID_MMDeviceEnumerator = guid('BCDE0395-E52F-467C-8E3D-C4579291692E');
const IID_IMMDeviceEnumerator = guid('A95664D2-9614-4F35-A746-DE8DB63617E6');
const IID_IAudioMeterInformation = guid('C02216F6-8C67-4B5B-9D00-D008E73E0064');
const CoCreateInstance = ole32.func('long __stdcall CoCreateInstance(const K_GUID *clsid, void *outer, uint32_t ctx, const K_GUID *iid, _Out_ void **ppv)');
const P_GetDefault = koffi.proto('long __stdcall K_GetDefaultAudioEndpoint(void *self, int flow, int role, _Out_ void **dev)');
const P_Activate = koffi.proto('long __stdcall K_Activate(void *self, const K_GUID *iid, uint32_t ctx, void *params, _Out_ void **out)');
const P_GetPeak = koffi.proto('long __stdcall K_GetPeakValue(void *self, _Out_ float *peak)');
const P_Release = koffi.proto('uint32_t __stdcall K_Release(void *self)');
function vcall(obj, index, proto, ...args) {
  const vt = koffi.decode(obj, 'void *');
  const fn = koffi.decode(vt, index * 8, 'void *');
  return koffi.call(fn, proto, obj, ...args);
}
class Meter {
  constructor() { this.meter = null; this.fail = 0; this.opened = 0; }
  open() {
    this.close();
    const en = [null];
    let hr = CoCreateInstance(CLSID_MMDeviceEnumerator, null, 23 /* CLSCTX_ALL */, IID_IMMDeviceEnumerator, en);
    if (hr !== 0 || !en[0]) throw new Error('no device enumerator (0x' + (hr >>> 0).toString(16) + ')');
    try {
      const dev = [null];
      hr = vcall(en[0], 4, P_GetDefault, 0 /* eRender */, 1 /* eMultimedia */, dev);
      if (hr !== 0 || !dev[0]) throw new Error('no default speakers (0x' + (hr >>> 0).toString(16) + ')');
      try {
        const m = [null];
        hr = vcall(dev[0], 3, P_Activate, IID_IAudioMeterInformation, 23, null, m);
        if (hr !== 0 || !m[0]) throw new Error('no peak meter (0x' + (hr >>> 0).toString(16) + ')');
        this.meter = m[0];
        this.opened = Date.now();
      } finally { vcall(dev[0], 2, P_Release); }
    } finally { vcall(en[0], 2, P_Release); }
  }
  close() {
    if (this.meter) { try { vcall(this.meter, 2, P_Release); } catch (e) {} }
    this.meter = null;
  }
  // 0..1, or 0 when unavailable
  peak() {
    const now = Date.now();
    if (!this.meter || now - this.opened > 45000) {
      if (now < this.fail) return 0;
      try { this.open(); } catch (e) { this.fail = now + 15000; this.lastError = e.message; return 0; }
    }
    const v = [0];
    try {
      const hr = vcall(this.meter, 3, P_GetPeak, v);
      if (hr !== 0) { this.close(); return 0; }
    } catch (e) { this.close(); this.fail = now + 15000; this.lastError = e.message; return 0; }
    return v[0] || 0;
  }
}

module.exports = { listWindows, rectOf, mouseDown, setCursor, lastInputTick, registerKeyboard, isKeyDown, Meter, WS_EX_LAYERED, WS_EX_NOACTIVATE };
